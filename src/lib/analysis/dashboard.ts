import { CRYPTO_ASSETS } from "@/config/assets";
import { logError } from "@/lib/logger";
import type { AssetOverview, DataMeta, DominanceData, FearGreedData, GlobalMarketData, MarketDataProvider } from "@/types/market";
import { computeMarketAlerts, computeMarketState, relativeStrength, type MarketAlertItem, type MarketState } from "./market-state";

export interface ScoreSummary {
  score: number;
  recommendation: string;
  createdAt: string;
  id: string;
}

export interface RankedAsset {
  overview: AssetOverview;
  strength: number;
  score: ScoreSummary | null;
}

export interface DashboardData {
  global: GlobalMarketData | null;
  dominance: DominanceData | null;
  fearGreed: FearGreedData | null;
  state: MarketState;
  strongest: RankedAsset[];
  weakest: RankedAsset[];
  alerts: MarketAlertItem[];
  hasAlertReadings: boolean;
  meta: DataMeta;
}

type ScoresLookup = (symbols: string[]) => Promise<Record<string, ScoreSummary>>;

/** تجميع بيانات لوحة التحكم من أي مزود — يُستخدم على الخادم وفي النسخة الثابتة */
export async function buildDashboardData(provider: MarketDataProvider, scoresFor: ScoresLookup): Promise<DashboardData> {
  const safe = <T,>(p: Promise<T>, ctx: string): Promise<T | null> => p.catch((e) => (logError(ctx, e), null));
  const coins = CRYPTO_ASSETS.filter((a) => a.kind === "CRYPTO").map((a) => a.symbol);
  const [global, dominance, fearGreed, btcDaily, overviews] = await Promise.all([
    safe(provider.getGlobalMarketData(), "dash.global"),
    safe(provider.getDominanceData(), "dash.dominance"),
    safe(provider.getFearGreedIndex(), "dash.fng"),
    safe(provider.getOHLCV("BTC", "1d"), "dash.btc"),
    safe(provider.getAssetsOverview ? provider.getAssetsOverview(coins) : Promise.all(coins.map((s) => provider.getAssetOverview(s))), "dash.overviews"),
  ]);
  const list = overviews ?? [];
  const scores = await scoresFor(list.map((o) => o.symbol)).catch(() => ({}) as Record<string, ScoreSummary>);
  const ranked = list.flatMap((overview): RankedAsset[] => {
    const strength = relativeStrength(overview);
    return strength == null ? [] : [{ overview, strength, score: scores[overview.symbol] ?? null }];
  }).sort((a, b) => b.strength - a.strength);
  const feeds = [global, dominance, fearGreed, btcDaily, ...list];
  const stale = feeds.some((feed) => feed?.meta.isStale);
  const isMock = feeds.some((feed) => feed?.meta.isMock);
  return {
    global,
    dominance,
    fearGreed,
    state: computeMarketState(global, dominance, fearGreed, btcDaily?.candles ?? null),
    strongest: ranked.filter((r) => r.strength > 0).slice(0, 5),
    weakest: ranked.filter((r) => r.strength < 0).slice(-5).reverse(),
    alerts: computeMarketAlerts(list, dominance, fearGreed, stale),
    hasAlertReadings: fearGreed != null || dominance?.btcDominanceChange24h != null ||
      dominance?.usdtDominanceChange24h != null || list.some((overview) => overview.change24h != null),
    meta: {
      source: global?.meta.source ?? "غير متاح",
      fetchedAt: global?.meta.fetchedAt ?? new Date().toISOString(),
      dataTime: global?.meta.dataTime,
      isStale: stale,
      isMock,
    },
  };
}
