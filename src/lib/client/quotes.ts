import { getAssetConfig } from "@/config/assets";
import type { AssetOverview, DataMeta, OHLCV } from "@/types/market";

export interface Quote {
  symbol: string;
  price: number;
  change24h: number | null;
  change7d: number | null;
  meta: DataMeta;
}

const STEP = 15 * 60_000;
const DAY = 86_400_000;
/** شمعة أقدم من هذا تعني أن الزوج متوقف أو المصدر متأخر، فلا يصلح سعرها سعرًا حاليًا */
const MAX_AGE = 2 * STEP + 5 * 60_000;

export const hasBackup = (symbol: string) => {
  const cfg = getAssetConfig(symbol);
  return Boolean(cfg?.binanceSymbol) && cfg?.kind === "CRYPTO";
};

/** سعر من شموع 15 دقيقة عند غياب المصدر الأساسي، أو null إن لم تكن حديثة */
export function quoteFromCandles(symbol: string, candles: OHLCV[], meta: DataMeta, now = Date.now()): Quote | null {
  const last = candles.at(-1);
  if (!last || !(last.close > 0) || now - last.time > MAX_AGE) return null;
  const dayAgo = candles.find((c) => c.time + STEP >= now - DAY && c.time + STEP <= now - DAY + 2 * STEP);
  return { symbol, price: last.close, change24h: dayAgo ? (last.close / dayAgo.close - 1) * 100 : null, change7d: null, meta };
}

const usable = (a: AssetOverview): a is AssetOverview & { price: number } => a.price != null;

/**
 * أسعار الأصول المطلوبة: المصدر الأساسي أولًا، ثم الشموع لكل أصل غاب سعره.
 * الأصل الذي لا سعر له في المصدرين لا يظهر في النتيجة.
 */
export async function loadQuotes<T extends AssetOverview>(symbols: string[], primary: () => Promise<T[]>, candles: (symbol: string) => Promise<{ candles: OHLCV[]; meta: DataMeta }>) {
  const assets = await primary().catch(() => [] as T[]);
  const quotes = new Map<string, Quote>();
  for (const a of assets) if (usable(a)) quotes.set(a.symbol, { symbol: a.symbol, price: a.price, change24h: a.change24h, change7d: a.change7d, meta: a.meta });
  // السعر القديم المحفوظ يُستبدل بسعر حديث إن توفر، ويبقى مع وسمه إن لم يتوفر
  await Promise.all(symbols.filter((s) => (!quotes.has(s) || quotes.get(s)!.meta.isStale) && hasBackup(s)).map(async (s) => {
    const data = await candles(s).catch(() => null);
    const quote = data && !data.meta.isStale ? quoteFromCandles(s, data.candles, data.meta) : null;
    if (quote) quotes.set(s, { ...quote, change7d: quotes.get(s)?.change7d ?? null });
  }));
  return { assets, quotes };
}
