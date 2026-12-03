import { z } from "zod";
import type { MarketDataProvider } from "@/types/market";
import { DAY, change, evidence, metric, nullable, numeric, ratio, request, timestamp } from "./observations";
import type { Headline, Section } from "./types";

const fredSeries = [
  ["DFF", "الفائدة الفيدرالية الفعلية", "%", 5],
  ["DGS10", "عائد سندات الخزانة الأمريكية 10 سنوات", "%", 5],
  ["DTWEXBGS", "مؤشر الدولار المرجّح تجارياً", "نقطة", 12],
  ["CPIAUCSL", "التضخم الأمريكي السنوي", "%", 65],
  ["M2SL", "المعروض النقدي الأمريكي M2", "مليار USD", 65],
  ["WALCL", "أصول الاحتياطي الفيدرالي", "مليون USD", 12],
  ["WTREGEN", "حساب الخزانة الأمريكية لدى الاحتياطي", "مليون USD", 12],
  ["RRPONTSYD", "إعادة الشراء العكسي لليلة واحدة", "مليار USD", 5],
] as const;

const fredSchema = z.object({ observations: z.array(z.object({ date: z.string(), value: z.string() })) });

async function fredObservations(id: string, key?: string) {
  if (key) {
    const params = new URLSearchParams({ series_id: id, api_key: key, file_type: "json", sort_order: "desc", limit: "16" });
    const res = await request(`https://api.stlouisfed.org/fred/series/observations?${params}`, fredSchema).catch(() => null);
    if (res) return res.observations;
  }
  const start = new Date(Date.now() - 490 * DAY).toISOString().slice(0, 10);
  try {
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`, {
      signal: AbortSignal.timeout(9_000), cache: "no-store", redirect: "error",
    });
    if (!res.ok) return null;
    const [header, ...rows] = (await res.text()).trim().split(/\r?\n/);
    if (header !== `observation_date,${id}` && header !== `DATE,${id}`) return null;
    return rows.flatMap((line) => {
      const [date, value, extra] = line.split(",");
      return date && value && extra === undefined ? [{ date, value }] : [];
    });
  } catch {
    return null;
  }
}

export async function macro(): Promise<Section> {
  const key = process.env.FRED_API_KEY;
  const metrics = await Promise.all(fredSeries.map(async ([id, label, unit, days]) => {
    const link = `https://fred.stlouisfed.org/series/${id}`;
    const absent = (note: string) => metric(id, label, unit, null, evidence("FRED", link), note);
    const res = await fredObservations(id, key);
    if (!res) return absent("تعذر جلب سلسلة FRED");
    const rows = res.flatMap((r) => {
      const value = numeric(r.value);
      return value !== null && timestamp(r.date) ? [{ ...r, value }] : [];
    }).sort((a, b) => b.date.localeCompare(a.date));
    const [mostRecent, prior] = rows;
    if (!mostRecent) return absent("السلسلة فارغة");
    const source = evidence("FRED", link, timestamp(mostRecent.date), new Date().toISOString(), days * DAY);
    if (id === "CPIAUCSL") {
      const past = rows.find((r) => Number(r.date.slice(0, 4)) === Number(mostRecent.date.slice(0, 4)) - 1 && r.date.slice(4, 7) === mostRecent.date.slice(4, 7));
      return metric(id, label, unit, change(mostRecent.value, past?.value), source, "التغير عن الشهر نفسه من العام السابق في السلسلة المعدّلة موسمياً");
    }
    return metric(id, label, unit, mostRecent.value, source, undefined, prior?.value);
  }));
  const rates = metrics.filter((m) => (m.key === "DFF" || m.key === "DGS10") && m.value !== null && m.previous !== undefined && !m.evidence.stale);
  const assessment = rates.length
    ? rates.map((m) => `${m.label} ${m.value! > m.previous! ? "ارتفع" : m.value! < m.previous! ? "انخفض" : "استقر"} مقارنة بالقراءة السابقة.`).join(" ")
    : "بيانات الفائدة الحديثة غير كافية للحكم على اتجاهها.";
  return { key: "macro", title: "الاقتصاد الكلي", assessment, metrics };
}

const stableUrl = "https://stablecoins.llama.fi/stablecoincharts/all";
const stableSchema = z.array(z.object({
  date: z.coerce.number().int().positive(),
  totalCirculatingUSD: z.record(z.number().finite()),
}));

export async function liquidity(provider: MarketDataProvider): Promise<Section> {
  const [response, books] = await Promise.all([
    request(stableUrl, stableSchema).catch(() => []),
    Promise.all(["BTC", "ETH"].map(async (coin) => ({
      coin,
      book: await provider.getOrderBook?.(coin, 500).catch(() => null),
    }))),
  ]);
  const rows = response
    .filter((r) => r.date * 1000 + DAY <= Date.now())
    .map((r) => ({ date: r.date, usd: r.totalCirculatingUSD.peggedUSD }))
    .filter((r) => r.usd > 0)
    .sort((a, b) => b.date - a.date);
  const latest = rows[0];
  const prior = latest && rows.find((r) => r.date === latest.date - 7 * 86_400);
  const weekly = change(latest?.usd, prior?.usd);
  const source = evidence("DefiLlama", "https://defillama.com/stablecoins", latest ? timestamp(latest.date * 1000) : null, response.length ? new Date().toISOString() : null, 3 * DAY);
  const assessment = weekly === null || source.stale
    ? "لا تتوفر قراءة أسبوعية حديثة للمعروض."
    : weekly > 0 ? "ازداد معروض العملات المستقرة الدولارية خلال أسبوع." : weekly < 0 ? "تقلص معروض العملات المستقرة الدولارية خلال أسبوع." : "استقر معروض العملات المستقرة الدولارية على أساس أسبوعي.";
  const depth = books.flatMap(({ coin, book }) => {
    const doc = "https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints#order-book";
    const real = book && !book.meta.isMock ? book : null;
    const src = evidence("Binance Spot", doc, timestamp(real?.meta.dataTime), real?.meta.fetchedAt ?? null);
    src.stale ||= Boolean(real?.meta.isStale);
    const valid = (levels: { price: number; quantity: number }[]) => levels.filter((level) =>
      Number.isFinite(level.price) && level.price > 0 && Number.isFinite(level.quantity) && level.quantity > 0);
    const bids = valid(real?.bids ?? []);
    const asks = valid(real?.asks ?? []);
    const bid = Math.max(...bids.map((level) => level.price));
    const ask = Math.min(...asks.map((level) => level.price));
    const mid = ask >= bid && bid > 0 && Number.isFinite(ask) ? (bid + ask) / 2 : null;
    const sum = (levels: typeof bids) => mid === null ? null : levels.reduce((n, level) => n +
      (Math.abs(level.price / mid - 1) <= 0.0025 ? level.price * level.quantity : 0), 0);
    const scope = "ضمن ±0.25% من منتصف السعر، من أول 500 مستوى في الدفتر. قد يتغير فوراً.";
    return [
      metric(`${coin}-spread`, `${coin} · فرق أفضل عرض وطلب`, "%", mid === null ? null : (ask - bid) * 100 / mid, src),
      metric(`${coin}-bid-depth`, `${coin} · عمق الشراء المرصود`, "USDT", sum(bids), src, scope),
      metric(`${coin}-ask-depth`, `${coin} · عمق البيع المرصود`, "USDT", sum(asks), src, scope),
    ];
  });
  return {
    key: "liquidity", title: "السيولة", assessment,
    metrics: [
      metric("stable-supply", "معروض العملات المستقرة المرتبطة بالدولار", "USD", latest?.usd, source, "المعروض المقوّم بالدولار من DefiLlama"),
      metric("stable-week", "تغير المعروض في 7 أيام", "%", weekly, source, "التغير في المعروض لا يحدد وجهة الأموال أو عمق دفاتر الأوامر"),
      ...depth,
    ],
  };
}

export async function dominance(provider: MarketDataProvider): Promise<Section> {
  const global = await provider.getGlobalMarketData().catch(() => null);
  const link = global?.meta.source.startsWith("CoinMarketCap") ? "https://coinmarketcap.com/charts/" : "https://www.coingecko.com/en/global-charts";
  const source = evidence(global?.meta.source ?? "CoinGecko / CoinMarketCap", link, timestamp(global?.meta.dataTime), global?.meta.fetchedAt ?? null, DAY / 12);
  source.stale ||= Boolean(global?.meta.isStale);
  const live = global && !global.meta.isMock ? global : null;
  const share = (value?: number | null) => {
    const part = ratio(value, live?.totalMarketCap);
    return part != null && part <= 1 ? part * 100 : null;
  };
  const btc = share(live?.btcMarketCap);
  const eth = share(live?.ethMarketCap);
  const usdt = share(live?.usdtMarketCap);
  const alt = btc !== null && eth !== null && btc + eth <= 100 ? 100 - btc - eth : null;
  const delta = live?.marketCapChange24h;
  return {
    key: "dominance", title: "السوق والهيمنة",
    assessment: delta == null || source.stale ? "اتجاه القيمة السوقية اليومية غير مؤكد."
      : delta > 0 ? "ارتفعت القيمة السوقية الإجمالية خلال 24 ساعة." : delta < 0 ? "انخفضت القيمة السوقية الإجمالية خلال 24 ساعة." : "استقرت القيمة السوقية الإجمالية خلال 24 ساعة.",
    metrics: [
      metric("total-cap", "القيمة السوقية الإجمالية", "USD", live?.totalMarketCap, source),
      metric("market-change", "تغير القيمة السوقية في 24 ساعة", "%", delta, source),
      metric("spot-volume", "حجم السوق المنشور في 24 ساعة", "USD", live?.totalVolume24h, source),
      metric("btc-share", "هيمنة بيتكوين", "%", btc, source, "القيمة السوقية للعملة ÷ إجمالي السوق"),
      metric("eth-share", "هيمنة إيثيريوم", "%", eth, source, "القيمة السوقية للعملة ÷ إجمالي السوق"),
      metric("usdt-share", "هيمنة تيثر", "%", usdt, source, "القيمة السوقية للعملة ÷ إجمالي السوق"),
      metric("alt-share", "حصة السوق باستثناء BTC وETH", "%", alt, source, "تشمل العملات المستقرة"),
    ],
  };
}

const cmRows = z.object({ data: z.array(z.object({ time: z.string(), AdrActCnt: z.string().nullish(), TxCnt: z.string().nullish() })) });

export async function onChain(): Promise<Section> {
  const docs = "https://docs.coinmetrics.io/api/v4#tag/Timeseries/operation/getTimeseriesAssetMetrics";
  const metrics = await Promise.all(["btc", "eth"].map(async (asset) => {
    const since = new Date(Date.now() - 12 * DAY).toISOString().slice(0, 10);
    const base = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics";
    const rows = await request(`${base}?assets=${asset}&metrics=AdrActCnt,TxCnt&frequency=1d&start_time=${since}`, cmRows).catch(() => null);
    const records = (rows?.data ?? []).filter((r) => {
      const time = timestamp(r.time);
      return time && Date.parse(time) + DAY <= Date.now();
    }).sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    const symbol = asset.toUpperCase();
    return ([
      ["AdrActCnt", "العناوين النشطة", "عنوان"],
      ["TxCnt", "المعاملات المنشورة", "معاملة"],
    ] as const).flatMap(([key, label, unit]) => {
      const recent = records.find((r) => numeric(r[key]) !== null);
      const past = recent && records.find((r) => Date.parse(r.time) === Date.parse(recent.time) - 7 * DAY);
      const source = evidence("Coin Metrics Community", docs, timestamp(recent?.time), rows ? new Date().toISOString() : null, 4 * DAY);
      return [
        metric(`${asset}-${key}`, `${symbol} · ${label}`, unit, recent?.[key], source, "آخر يوم مكتمل متاح"),
        metric(`${asset}-${key}-week`, `${symbol} · تغير ${label} عن اليوم المقابل قبل أسبوع`, "%", change(numeric(recent?.[key]), numeric(past?.[key])), source),
      ];
    });
  }));
  const signals = metrics.flat().filter((m) => m.key.includes("AdrActCnt-week") && m.value !== null && !m.evidence.stale);
  const summary = signals.map((m) => `${m.key.slice(0, 3).toUpperCase()} · ${m.value! > 0 ? "ازداد" : m.value! < 0 ? "انخفض" : "استقر"} عدد العناوين النشطة عن اليوم المقابل قبل أسبوع.`).join(" ");
  return { key: "network", title: "نشاط الشبكات",
    assessment: [summary, "قراءات يومية. قد يستخدم الشخص الواحد عدة عناوين."].filter(Boolean).join(" "), metrics: metrics.flat() };
}

const protocolSchema = z.array(z.object({
  gecko_id: z.string().nullish(), tvl: nullable, change_7d: nullable,
}));

export async function protocolFundamentals() {
  const response = await request("https://api.llama.fi/protocols", protocolSchema).catch(() => null);
  const byId = new Map<string, z.output<typeof protocolSchema>[number]>();
  for (const item of response ?? []) {
    if (item.gecko_id && item.tvl != null && item.tvl > (byId.get(item.gecko_id)?.tvl ?? 0)) {
      byId.set(item.gecko_id, item);
    }
  }
  return { byId, evidence: evidence("DefiLlama", "https://defillama.com/protocols", null, response ? new Date().toISOString() : null) };
}

export async function headlines(provider: MarketDataProvider) {
  const result = await provider.getMarketNews().catch(() => null);
  const source = evidence("CryptoPanic", "https://cryptopanic.com/", null, result?.meta.source === "CryptoPanic" ? result.meta.fetchedAt : null);
  source.stale = Boolean(result?.meta.isStale);
  const news: Headline[] = (result && !result.meta.isMock ? result.items : []).flatMap((item) => {
    const time = timestamp(item.publishedAt);
    try {
      const link = new URL(item.url);
      if (link.protocol !== "https:" || link.username || link.password || !time || Date.parse(time) > Date.now() + 300_000 || !item.title.trim()) return [];
      return [{ title: item.title.trim().slice(0, 360), sentiment: item.sentiment, evidence: { ...source, provider: item.source || "CryptoPanic", url: link.href, observedAt: time } }];
    } catch {
      return [];
    }
  }).sort((a, b) => b.evidence.observedAt!.localeCompare(a.evidence.observedAt!)).slice(0, 8);
  const voted = news.filter((entry) => entry.sentiment !== undefined);
  const positive = voted.filter((entry) => entry.sentiment === "positive").length;
  const negative = voted.filter((entry) => entry.sentiment === "negative").length;
  const votes = !voted.length || source.stale ? "لا تتوفر إشارات تصويت حديثة لهذه العينة."
    : `في عينة من ${voted.length} عناوين متاحة بتصويت، ${positive} بإشارة إيجابية و${negative} بإشارة سلبية وفق أصوات CryptoPanic.`;
  const newsStatus = news.length ? votes
    : result?.meta.note ?? "لم تتوفر عناوين موثقة من CryptoPanic.";
  return { news, newsStatus, newsEvidence: source };
}
