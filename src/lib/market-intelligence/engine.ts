import { HttpError } from "@/lib/errors";
import type { MarketDataProvider } from "@/types/market";
import { dominance, headlines, liquidity, macro, onChain, protocolFundamentals } from "./context";
import { etfs, futures, liquidations, options } from "./derivatives";
import { PREDICTION_NOTE, predictionMarkets } from "./predictions";
import { mapLimit, metric } from "./observations";
import { evaluateAsset, MIN_MARKET_CAP, MIN_VOLUME, RESULT_LIMIT, SHORTLIST_SIZE, snapshotCriteria, total } from "./ranking";
import { buildReportBrief } from "./report-brief";
import { shariaStatus, type ShariaReviews } from "./sharia";
import type { Coverage, FeedStatus, Headline, MarketReport, Opportunity, ReportKind, Section } from "./types";
import { excludedCategories, marketUniverse, resolveAsset, type Listing } from "./universe";

export const METHODOLOGY = "يمسح المحرك صفحات سوق CoinGecko ويصفّي العملات المستقرة والرموز ذات الرافعة وفق تصنيف المزود. يتطلب الترشيح قيمة سوقية من 5 ملايين دولار وحجماً يومياً من 250 ألف دولار. ترتّب المرحلة الأولى بـ18 معياراً، ثم يُحلل أفضل 14 مرشحاً بحد أقصى على 30 معياراً، وتظهر حتى 5 نتائج من المرحلة الثانية. لكل معيار 10 نقاط. المعايير المفقودة أو القديمة تبقى بلا نقاط، وتظهر تغطية مستقلة. يلزم 22 معياراً حديثاً على الأقل و50 شمعة متصلة للترشيح النهائي.";

export interface AnalysisRequest {
  kind: ReportKind;
  query?: string;
  shariaOnly: boolean;
}

function conclude(kind: ReportKind, sections: Section[], assets: Opportunity[], coverage: Coverage | null) {
  if (kind === "asset") return assets[0].verdict;
  const usable = (key: string) => sections.flatMap((s) => s.metrics).find((m) => m.key === key && !m.evidence.stale)?.value ?? null;
  const market = usable("market-change");
  const stable = usable("stable-week");
  const regime = market == null || stable == null
    ? "الصورة العامة غير مكتملة بسبب نقص بيانات الهيمنة أو السيولة الحديثة."
    : market > 0 && stable > 0 ? "قراءات السوق والمعروض المستقر تدعم مراقبة فرص مشروطة."
      : market < 0 && stable < 0 ? "ضعف السوق وانكماش المعروض المستقر يدعمان الحذر."
        : "إشارات السوق والسيولة متباينة أو مستقرة، ويُفضّل انتظار تأكيد الاتجاه.";
  const screening = coverage
    ? coverage.complete
      ? assets.length ? `وصل ${assets.length} من الأصول إلى القائمة النهائية.` : "لم يتأهل أي أصل للقائمة النهائية ضمن البيانات المتاحة."
      : "مسح CoinGecko غير مكتمل. أي نتائج تخص النطاق المستلم فقط."
    : "";
  const funding = usable("BTC-funding");
  const openInterest = usable("BTC-oi-change");
  const etf = usable("BTC-etf-five");
  const leverage = funding !== null && funding > 0 && openInterest !== null && openInterest >= 5
    ? "صعود القيمة الاسمية للعقود المفتوحة مع تمويل BTC موجب يستدعي الحذر من الرافعة." : "";
  const fundFlow = etf !== null && market !== null && etf * market < 0
    ? "صافي تدفق صناديق BTC لآخر خمس جلسات يعاكس اتجاه السوق اليومي." : "";
  return [regime, fundFlow, leverage, screening].filter(Boolean).join(" ");
}

function technicalBenchmarks(assets: Opportunity[]): Section {
  return {
    key: "spot-technical", title: "الاتجاه الفني للسوق",
    assessment: "قراءات BTC وETH على شموع 4 ساعات مكتملة. مستويات الأصول المدرجة مبنية على الدعم والمقاومة وATR، والسيناريوهات تقديرات مشروطة.",
    metrics: assets.flatMap((asset) => asset.criteria.filter((c) => ["ema50", "rsi", "atr", "adx"].includes(c.id)).map((c) =>
      metric(`${asset.symbol}-${c.id}`, `${asset.symbol} · ${c.label}`, "", c.value, c.evidence))),
  };
}

interface AnalysisSources {
  loadShariaReviews?: () => Promise<ShariaReviews | null>;
  publishedNews?: () => Promise<{ items: Headline[]; sources: FeedStatus[] }>;
  publicStatements?: () => Promise<{ items: Headline[]; status: FeedStatus }[]>;
  bitcoinActivity?: () => Promise<Section>;
  publishedSections?: Section[];
  browser?: boolean;
}

export async function analyseMarket(provider: MarketDataProvider, input: AnalysisRequest, sources: AnalysisSources = {}): Promise<MarketReport> {
  const { kind, query, shariaOnly } = input;
  const scan = kind === "market" || kind === "opportunities";
  const market = kind === "market";
  const coin = kind === "asset";
  function publishedOrLive(key: string, live: () => Promise<Section>) {
    const section = sources.publishedSections?.find(s => s.key === key && s.metrics.some(m => m.value !== null && !m.evidence.stale));
    return section ?? live();
  }
  const [sections, news, protocols, reviews, universe, exclusions, selected, btcFallback, predictions, statements, activity] = await Promise.all([
    kind === "predictions" ? Promise.resolve<Section[]>([]) : Promise.all([
      publishedOrLive("macro", macro), liquidity(provider),
      ...(kind === "liquidity" || market ? [publishedOrLive("etf", etfs), futures(), publishedOrLive("liquidations", liquidations), options()] : []),
      dominance(provider),
      ...(market || coin ? [onChain()] : []),
    ]),
    market || coin ? headlines(provider, sources.publishedNews?.()) : Promise.resolve(null),
    scan || coin ? protocolFundamentals() : Promise.resolve(null),
    scan || coin ? sources.loadShariaReviews?.() ?? Promise.resolve(null) : Promise.resolve(null),
    scan ? marketUniverse(sources.browser ? 12 : undefined) : Promise.resolve(null),
    scan ? excludedCategories() : Promise.resolve(null),
    coin && query ? resolveAsset(query).catch(() => { throw new HttpError(503, "تعذر الوصول إلى بحث CoinGecko حالياً"); }) : Promise.resolve(null),
    coin ? resolveAsset("bitcoin").then((r) => r.asset).catch(() => null) : Promise.resolve(null),
    market || kind === "predictions" ? predictionMarkets() : Promise.resolve([]),
    market ? sources.publicStatements?.() ?? Promise.resolve([]) : Promise.resolve([]),
    market ? sources.bitcoinActivity?.() ?? Promise.resolve(null) : Promise.resolve(null),
  ]);
  const btc = universe?.assets.find((a) => a.id === "bitcoin") ?? btcFallback ?? undefined;
  const assets: Opportunity[] = [];
  let coverage: Coverage | null = null;
  const evaluate = (listing: Listing, snapshot = snapshotCriteria(listing, btc)) =>
    evaluateAsset(listing, snapshot, protocols!, shariaStatus(listing.id, reviews));
  if (coin) {
    if (!selected?.asset) {
      const choices = selected?.matches.slice(0, 8).map((item) => item.id).join("، ");
      throw new HttpError(choices ? 422 : 404, choices
        ? `الرمز ملتبس أو لا توجد له تسعيرة. استخدم معرّف CoinGecko من القائمة التالية. ${choices}`
        : "لم يُعثر على أصل مطابق في CoinGecko.");
    }
    const asset = await evaluate(selected.asset);
    if (shariaOnly && asset.sharia.status !== "approved") {
      asset.verdict = "مستبعد عند تفعيل الفلترة الشرعية وفق سجل المراجعات";
      asset.entry = null;
      asset.invalidation = null;
      asset.targets = [];
      asset.invalidationDistancePct = null;
      asset.rewardRisk = null;
      asset.scenarios = ["توقفت خطة الدخول لهذا الأصل لأن المراجعة المعتمدة غير متاحة أو تستبعده."];
    }
    assets.push(asset);
  }
  if (universe && exclusions) {
    const eligible = universe.assets.filter((a) => !a.evidence.stale &&
      (a.market.market_cap ?? 0) >= MIN_MARKET_CAP && (a.market.total_volume ?? 0) >= MIN_VOLUME &&
      (a.market.current_price ?? 0) > 0 && !exclusions.ids.has(a.id) &&
      (!shariaOnly || shariaStatus(a.id, reviews).status === "approved"));
    const shortlist = eligible.map((listing) => {
      const snapshot = snapshotCriteria(listing, btc);
      return { listing, snapshot, ...total(snapshot) };
    }).sort((a, b) => b.score - a.score || b.assessed - a.assessed || a.listing.id.localeCompare(b.listing.id)).slice(0, SHORTLIST_SIZE);

    const measured = new Map<string, Promise<Opportunity>>();
    const analysed = (listing: Listing, snapshot?: ReturnType<typeof snapshotCriteria>) => {
      const existing = measured.get(listing.id);
      if (existing) return existing;
      const next = evaluate(listing, snapshot);
      measured.set(listing.id, next);
      return next;
    };
    const benchmarkListings = market ? universe.assets.filter((a) => a.id === "bitcoin" || a.id === "ethereum") : [];
    const [finalists, benchmarks] = await Promise.all([
      mapLimit(shortlist, 4, (r) => analysed(r.listing, r.snapshot)),
      Promise.all(benchmarkListings.map((a) => analysed(a))),
    ]);
    assets.push(...finalists.filter((a) => a.assessed >= 22 && !a.levelsEvidence.stale &&
      !a.priceEvidence.stale && a.verdict !== "بيانات غير كافية لاتخاذ قرار" && a.verdict !== "استبعاد حالياً")
      .sort((a, b) => b.score - a.score || b.assessed - a.assessed || a.id.localeCompare(b.id)).slice(0, RESULT_LIMIT));
    if (market) sections.push(technicalBenchmarks(benchmarks));
    const complete = universe.complete && exclusions.complete;
    coverage = {
      provider: universe.evidence, complete, pages: universe.pages, listed: universe.assets.length,
      eligible: eligible.length, shortlisted: shortlist.length, assessed: finalists.filter((a) => a.assessed >= 22).length,
      note: [
        METHODOLOGY,
        complete ? "اكتملت صفحات المزود وتصنيفاته ضمن هذا المسح." : "توقف مسح الصفحات أو التصنيفات قبل اكتمال الاستجابة.",
        universe.note ?? "",
        shariaOnly ? reviews ? "الفلترة الشرعية تقبل فقط الأصول ذات مراجعة سارية في السجل المعدّ للخادم." : "لا يوجد سجل شرعي صالح ومهيأ." : "",
      ].filter(Boolean).join(" "),
    };
  }
  if (activity) sections.push(activity);
  sections.push(...predictions);
  const verdict = kind === "predictions"
    ? predictions.some((section) => section.metrics.some((m) => m.prediction))
      ? PREDICTION_NOTE
      : "لم تتوفر عقود بتسعير صالح ضمن العينة الحالية."
    : conclude(kind, sections, assets, coverage);
  const brief = buildReportBrief(kind, sections, assets, coverage, shariaOnly);
  const newsData = news ?? { news: [], newsStatus: "الأخبار ضمن تقارير السوق والعملات.", newsEvidence: { provider: "CryptoPanic", url: "https://cryptopanic.com/", observedAt: null, fetchedAt: null } };
  const commentary = statements.length ? {
    items: statements.flatMap((feed) => feed.items)
      .sort((a, b) => b.evidence.observedAt!.localeCompare(a.evidence.observedAt!)).slice(0, 14),
    sources: statements.map((feed) => feed.status),
  } : undefined;
  return {
    version: 1, createdAt: new Date().toISOString(), kind, query: query ?? null,
    shariaOnly, sections, assets, coverage, verdict, ...(brief ? { brief } : {}), ...(commentary ? { commentary } : {}), ...(sources.browser ? { scope: "browser" as const } : {}), ...newsData,
  };
}
