import { describe, expect, it, vi } from "vitest";
import { buildDashboardData } from "@/lib/analysis/dashboard";
import { computeMarketState } from "@/lib/analysis/market-state";
import { MockProvider } from "@/lib/providers/mock";
import type { MarketDataProvider } from "@/types/market";

describe("dashboard coverage", () => {
  it("reports missing risk and market phase when the readings are unavailable", () => {
    expect(computeMarketState(null, null, null, null)).toMatchObject({
      trend: "UNKNOWN", liquidity: "UNKNOWN", risk: null, phase: null,
    });
  });

  it("treats a reported zero volume as weak liquidity", async () => {
    const global = await new MockProvider().getGlobalMarketData();
    expect(computeMarketState({ ...global, totalVolume24h: 0 }, null, null, null)).toMatchObject({
      liquidity: "LOW", risk: null, phase: null,
    });
  });

  it("keeps positive and negative movers distinct on a short provider list", async () => {
    const mock = new MockProvider();
    const btc = await mock.getAssetOverview("BTC");
    const eth = await mock.getAssetOverview("ETH");
    const provider: MarketDataProvider = Object.assign(mock, {
      getAssetsOverview: vi.fn().mockResolvedValue([
        { ...btc, change24h: 4, change7d: 2, change30d: 1 },
        { ...eth, change24h: -4, change7d: -2, change30d: -1 },
      ]),
    });
    const dashboard = await buildDashboardData(provider, async () => ({}));
    expect(dashboard.strongest.map((asset) => asset.overview.symbol)).toEqual(["BTC"]);
    expect(dashboard.weakest.map((asset) => asset.overview.symbol)).toEqual(["ETH"]);
  });
});
