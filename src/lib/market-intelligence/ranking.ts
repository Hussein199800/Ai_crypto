import { z } from "zod";
import { getAssetConfig } from "@/config/assets";
import { computeKeyLevels } from "@/lib/analysis/levels";
import { adx, atr, ema, historicalVolatility, macd, maxDrawdown, rsi, supportResistance } from "@/lib/indicators";
import { BinanceClient } from "@/lib/providers/binance";
import type { OHLCV } from "@/types/market";
import type { protocolFundamentals } from "./context";
import { displayNumber } from "./format";
import { change, evidence, numeric, positive, ratio, timestamp } from "./observations";
import type { Criterion, Evidence, Opportunity, ShariaReview } from "./types";
import { cgRequest, type Listing } from "./universe";

export const MIN_MARKET_CAP = 5_000_000;
export const MIN_VOLUME = 250_000;
export const SHORTLIST_SIZE = 14;
export const RESULT_LIMIT = 5;
const minCriteria = 22;
const OHLC_DOC = "https://docs.coingecko.com/reference/coins-id-ohlc";
const SPOT_DOC = "https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints#klinecandlestick-data";
const HOUR = 3_600_000;
const binance = new BinanceClient();
type PriceBar = Pick<OHLCV, "time" | "open" | "high" | "low" | "close">;
type Fundamentals = Awaited<ReturnType<typeof protocolFundamentals>>;

const up = (low: number, high: number) => (value: number) => 10 * (value - low) / (high - low);
const down = (best: number, worst: number) => (value: number) => 10 - up(best, worst)(value);
const balanced = (best: number, tolerance: number) => (n: number) => 10 - 10 * Math.abs(n - best) / tolerance;
const logPoints = (min: number, max: number) => (n: number) => up(Math.log10(min), Math.log10(max))(Math.log10(n));
const percent = (n: number | null) => n === null ? null : 100 * n;
const relative = (n: number | null, benchmark?: number | null) => n != null && benchmark != null ? n - benchmark : null;

function criterion(id: string, label: string, rule: string, value: number | null, scoring: (value: number) => number, source: Evidence, inputs?: Evidence[]): Criterion {
  const safe = numeric(value);
  const computed = safe === null || source.stale || inputs?.some((item) => item.stale) ? null : scoring(safe);
  const points = computed === null || Number.isNaN(computed) ? null : Math.round(Math.min(10, Math.max(0, computed)));
  return { id, label, rule, value: safe, points, evidence: source, ...(inputs ? { inputs } : {}) };
}

export function snapshotCriteria(asset: Listing, btc?: Listing): Criterion[] {
  const a = asset.market;
  const src = asset.evidence;
  const p = a.current_price;
  const h = a.high_24h;
  const l = a.low_24h;
  const position = p !== null && h !== null && l !== null && h > l ? (p - l) * 100 / (h - l) : null;
  const c = (id: string, label: string, rule: string, value: number | null, scoring: (value: number) => number, inputs?: Evidence[]) =>
    criterion(id, label, rule, value, scoring, src, inputs);
  return [
    c("cap", "القيمة السوقية بالدولار", "تدرج لوغاريتمي من 5 ملايين إلى 10 مليارات", a.market_cap, logPoints(5e6, 10e9)),
    c("volume", "حجم التداول اليومي بالدولار", "تدرج لوغاريتمي من 250 ألف إلى 500 مليون", a.total_volume, logPoints(250e3, 500e6)),
    c("turnover", "دوران السوق اليومي %", "الأعلى عند 12% ويقل مع الابتعاد 20 نقطة مئوية", percent(ratio(a.total_volume, a.market_cap)), balanced(12, 20)),
    c("range", "اتساع نطاق اليوم %", "أفضل عند 2% أو أقل ويهبط إلى صفر عند 22%", change(h, l), down(2, 22)),
    c("position", "موقع السعر داخل نطاق اليوم %", "الأعلى عند 65% ويقل مع الابتعاد 65 نقطة", position, balanced(65, 65)),
    c("momentum-1h", "عائد الساعة %", "الأعلى عند +1% ويقل مع الابتعاد 5 نقاط", a.price_change_percentage_1h_in_currency, balanced(1, 5)),
    c("momentum-24h", "عائد 24 ساعة %", "الأعلى عند +3% ويقل مع الابتعاد 15 نقطة", a.price_change_percentage_24h_in_currency, balanced(3, 15)),
    c("momentum-7d", "عائد 7 أيام %", "الأعلى عند +8% ويقل مع الابتعاد 35 نقطة", a.price_change_percentage_7d_in_currency, balanced(8, 35)),
    c("momentum-14d", "عائد 14 يوماً %", "الأعلى عند +12% ويقل مع الابتعاد 55 نقطة", a.price_change_percentage_14d_in_currency, balanced(12, 55)),
    c("momentum-30d", "عائد 30 يوماً %", "الأعلى عند +20% ويقل مع الابتعاد 80 نقطة", a.price_change_percentage_30d_in_currency, balanced(20, 80)),
    c("momentum-200d", "عائد 200 يوم %", "تدرج من −45% إلى +60%", a.price_change_percentage_200d_in_currency, up(-45, 60)),
    c("momentum-1y", "عائد سنة %", "تدرج من −60% إلى +100%", a.price_change_percentage_1y_in_currency, up(-60, 100)),
    c("relative-7d", "التفوق على BTC في 7 أيام · نقاط مئوية", "تدرج من −12 إلى +12", relative(a.price_change_percentage_7d_in_currency, btc?.market.price_change_percentage_7d_in_currency), up(-12, 12), btc ? [btc.evidence] : undefined),
    c("relative-30d", "التفوق على BTC في 30 يوماً · نقاط مئوية", "تدرج من −25 إلى +25", relative(a.price_change_percentage_30d_in_currency, btc?.market.price_change_percentage_30d_in_currency), up(-25, 25), btc ? [btc.evidence] : undefined),
    c("dilution", "القيمة السوقية إلى التقييم المخفف %", "تدرج من 20% إلى 100%", percent(ratio(a.market_cap, a.fully_diluted_valuation)), up(20, 100)),
    c("circulation", "المتداول من الحد الأقصى للعرض %", "تدرج من 20% إلى 100%", percent(ratio(a.circulating_supply, a.max_supply)), up(20, 100)),
    c("ath", "البعد عن القمة التاريخية %", "تدرج من −90% إلى −10%", change(p, a.ath), up(-90, -10)),
    c("atl", "المضاعف فوق القاع التاريخي", "تدرج لوغاريتمي من مرة إلى 10 مرات", ratio(p, a.atl), logPoints(1, 10)),
  ];
}

export function total(criteria: Criterion[]) {
  return criteria.reduce((r, c) => ({
    score: r.score + (c.points ?? 0), assessed: r.assessed + Number(c.points !== null),
  }), { score: 0, assessed: 0 });
}

const rawOhlc = z.array(z.tuple([z.number().finite().positive(), positive, positive, positive, positive]));

function clean(bars: PriceBar[], interval: number) {
  return [...new Map(bars.filter((r) => timestamp(r.time) && r.time <= Date.now() &&
    [r.open, r.high, r.low, r.close].every((p) => Number.isFinite(p) && p > 0) &&
    r.high >= Math.max(r.open, r.close) && r.low <= Math.min(r.open, r.close))
    .map((bar) => [bar.time, bar])).values()].sort((a, b) => a.time - b.time).reduce<PriceBar[]>((run, bar) => {
    const prev = run.at(-1);
    if (prev && bar.time - prev.time !== interval) return [bar];
    run.push(bar);
    return run;
  }, []);
}

async function priceBars(asset: Listing) {
  const config = getAssetConfig(asset.symbol);
  const fetchedAt = () => new Date().toISOString();
  if (config?.coingeckoId === asset.id && config.binanceSymbol?.endsWith("USDT")) {
    const rows = await binance.klines(asset.symbol, "4h", 180).catch(() => []);
    const bars = clean(rows.map((bar) => ({ ...bar, time: bar.time + 4 * HOUR })), 4 * HOUR);
    if (bars.length >= 50 && Date.now() - bars.at(-1)!.time <= 10 * HOUR) {
      return { bars, source: evidence("Binance Spot · USDT", SPOT_DOC, timestamp(bars.at(-1)!.time), fetchedAt(), 10 * HOUR), quote: "USDT" as const };
    }
  }
  const rows = await cgRequest(`/coins/${encodeURIComponent(asset.id)}/ohlc?vs_currency=usd&days=30`, rawOhlc).catch(() => null);
  const bars = clean((rows ?? []).map(([time, open, high, low, close]) => ({ time, open, high, low, close })), 4 * HOUR);
  return {
    bars, quote: "USD" as const,
    source: evidence("CoinGecko OHLC · USD", OHLC_DOC, timestamp(bars.at(-1)?.time), rows ? fetchedAt() : null, 10 * HOUR),
  };
}

export async function evaluateAsset(asset: Listing, snapshot: Criterion[], protocols: Fundamentals, sharia: ShariaReview): Promise<Opportunity> {
  const { bars, source, quote } = await priceBars(asset);
  const closes = bars.map((r) => r.close);
  const close = closes.at(-1) ?? null;
  const last = (values: (number | null)[]) => values.at(-1) ?? null;
  const ema20 = last(ema(closes, 20));
  const ema50 = last(ema(closes, 50));
  const strength = last(rsi(closes, 14));
  const histogram = last(macd(closes).histogram);
  const movement = adx(bars);
  const adxLast = last(movement.adx);
  const diPlus = last(movement.plusDI);
  const diMinus = last(movement.minusDI);
  const atr14 = last(atr(bars, 14));
  const atrPct = percent(ratio(atr14, close));
  const tvl = protocols.byId.get(asset.id);
  const ta = (id: string, label: string, rule: string, value: number | null, scoring: (value: number) => number) =>
    criterion(id, label, rule, bars.length >= 30 ? value : null, scoring, source);
  const criteria = [
    ...snapshot,
    ta("ema20", "المسافة عن EMA20 على 4 ساعات %", "الأعلى عند +2% ويقل مع الابتعاد 12 نقطة", change(close, ema20), balanced(2, 12)),
    ta("ema50", "المسافة عن EMA50 على 4 ساعات %", "الأعلى عند +4% ويقل مع الابتعاد 20 نقطة", change(close, ema50), balanced(4, 20)),
    ta("ema-stack", "فرق EMA20 عن EMA50 %", "تدرج من −6% إلى +6%", change(ema20, ema50), up(-6, 6)),
    ta("rsi", "RSI(14) على 4 ساعات", "الأعلى عند 58 ويقل مع الابتعاد 32 نقطة", strength, balanced(58, 32)),
    ta("macd", "مدرج MACD من سعر الإغلاق %", "تدرج من −0.7% إلى +0.7%", close && histogram !== null ? histogram * 100 / close : null, up(-0.7, 0.7)),
    ta("adx", "قوة الاتجاه الموقعة بـ ADX", "إشارة ADX وفق اتجاه DI وتدرج من −35 إلى +35", adxLast !== null && diPlus !== null && diMinus !== null ? Math.sign(diPlus - diMinus) * adxLast : null, up(-35, 35)),
    ta("atr", "ATR(14) من سعر الإغلاق %", "أفضل حتى 1.5% ويهبط إلى صفر عند 12%", atrPct, down(1.5, 12)),
    ta("volatility", "التقلب السنوي من آخر 30 عائداً على 4 ساعات %", "أفضل حتى 35% ويهبط إلى صفر عند 180%", historicalVolatility(closes, 365 * 6, 30), down(35, 180)),
    ta("drawdown", "أقصى تراجع خلال آخر 30 شمعة %", "تدرج من −30% إلى −3%", bars.length >= 30 ? maxDrawdown(closes.slice(-30)) : null, up(-30, -3)),
    ta("close-momentum", "عائد آخر 6 شموع مكتملة %", "الأعلى عند +3% ويقل مع الابتعاد 16 نقطة", change(close, closes.at(-7)), balanced(3, 16)),
    criterion("tvl", "القيمة المقفلة لأكبر بروتوكول مطابق ÷ القيمة السوقية %", "تدرج من 1% إلى 75%", percent(ratio(tvl?.tvl, asset.market.market_cap)), up(1, 75), protocols.evidence, [asset.evidence]),
    criterion("tvl-growth", "تغير القيمة المقفلة في 7 أيام %", "تدرج من −25% إلى +25%، وقد يتأثر بأسعار الأصول", tvl?.change_7d ?? null, up(-25, 25), protocols.evidence),
  ];
  const { score, assessed } = total(criteria);
  const full = assessed >= minCriteria && bars.length >= 50 && !source.stale && !asset.evidence.stale;
  const pivots = close !== null ? supportResistance(bars, close) : { supports: [], resistances: [] };
  const levels = computeKeyLevels(close !== null ? { ...pivots, atr14, price: close, timeframe: "4h", fib: null } : null,
    score >= 150 ? "NEUTRAL" : "NO_BUY", !full);
  const trigger = levels.entryZone;
  const invalidation = trigger && levels.invalidation !== null && levels.invalidation > 0 && levels.invalidation < trigger.low
    ? levels.invalidation : null;
  const entry = invalidation !== null ? trigger : null;
  const distance = invalidation !== null && entry ? entry.high - invalidation : null;
  const target = levels.targets[0];
  const rewardRisk = distance && entry && target > entry.high ? (target - entry.high) / distance : null;
  const riskPercent = distance && entry ? 100 * distance / entry.high : null;
  const risk = !full || atrPct === null ? "غير مؤكد" : (atrPct >= 4 || (riskPercent ?? 0) >= 12) ? "مرتفع" : (atrPct >= 2 || (riskPercent ?? 0) >= 6) ? "متوسط" : "أقل نسبياً";
  const verdict = !full ? "بيانات غير كافية لاتخاذ قرار"
    : score < 150 ? "استبعاد حالياً"
      : score >= 180 && rewardRisk !== null && rewardRisk >= 2 && risk !== "مرتفع" ? "فرصة مشروطة بثبات الدعم"
        : "مراقبة وانتظار تأكيد";
  const price = (value: number) => `${displayNumber(value)} ${quote}`;
  const upper = levels.resistance1;
  const lower = levels.support1;
  const downside = invalidation ?? lower;
  const scenarios = full ? [
    upper !== null
      ? `صعودي · يدعمه إغلاق أربع ساعات فوق ${price(upper)}. يُبطل بإغلاق عائد دون المستوى.`
      : "صعودي · تُراجع الفرضية عند ظهور مقاومة قابلة للقياس.",
    lower !== null && upper !== null
      ? `محايد · المراقبة ما دامت الإغلاقات بين ${price(lower)} و${price(upper)}. يُبطل بإغلاق خارج النطاق.`
      : "محايد · المراقبة حتى يظهر نطاق يمكن تحديد حدّيه.",
    downside !== null
      ? `هبوطي · يدعمه إغلاق أربع ساعات دون ${price(downside)}. يُبطل باستعادة المستوى بإغلاق أربع ساعات.`
      : "هبوطي · تُراجع الفرضية عند ظهور دعم قابل للقياس.",
  ] : ["تُؤجل السيناريوهات الرقمية حتى تتوفر شموع حديثة وتغطية كافية."];
  return {
    id: asset.id, name: asset.name, symbol: asset.symbol, criteria, score, assessed, sharia,
    price: asset.market.current_price, priceEvidence: asset.evidence, quote, risk, verdict, entry, invalidation,
    invalidationDistancePct: riskPercent, targets: levels.targets, rewardRisk, levelsEvidence: source, scenarios,
  };
}
