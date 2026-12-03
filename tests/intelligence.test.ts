import { afterEach, describe, expect, it, vi } from "vitest";
import { botTokenMatches } from "@/lib/market-intelligence/archive";
import { compareReports } from "@/lib/market-intelligence/compare";
import { etfs, liquidations } from "@/lib/market-intelligence/derivatives";
import { dominance, liquidity } from "@/lib/market-intelligence/context";
import { reportText } from "@/lib/market-intelligence/format";
import { evidence, metric, numeric } from "@/lib/market-intelligence/observations";
import { evaluateAsset, snapshotCriteria, total } from "@/lib/market-intelligence/ranking";
import { shariaStatus } from "@/lib/market-intelligence/sharia";
import type { ArchiveItem, MarketReport } from "@/lib/market-intelligence/types";
import { marketUniverse, type Listing } from "@/lib/market-intelligence/universe";
import { CryptoPanicClient } from "@/lib/providers/cryptopanic";
import { MockProvider } from "@/lib/providers/mock";

const doc = "https://example.com/market-data";
function listing(stale = false): Listing {
  const source = evidence("Exchange", doc, new Date().toISOString());
  source.stale = stale;
  return {
    id: "bitcoin", name: "Bitcoin", symbol: "BTC", evidence: source,
    market: {
      id: "bitcoin", symbol: "btc", name: "Bitcoin", current_price: 100,
      market_cap: 10e9, fully_diluted_valuation: 12e9, total_volume: 500e6,
      high_24h: 110, low_24h: 90, ath: 125, atl: 1,
      circulating_supply: 20e6, max_supply: null,
      price_change_percentage_1h_in_currency: 1, price_change_percentage_24h_in_currency: 3,
      price_change_percentage_7d_in_currency: 8, price_change_percentage_14d_in_currency: 12,
      price_change_percentage_30d_in_currency: 20, price_change_percentage_200d_in_currency: 60,
      price_change_percentage_1y_in_currency: 100,
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("shared market intelligence", () => {
  it("returns exactly 30 criteria, never awards points for missing input and calculates from completed 4h candles", async () => {
    const step = 4 * 3_600_000;
    const end = Math.floor(Date.now() / step) * step;
    const candles = Array.from({ length: 150 }, (_, i) => {
      const start = end - (150 - i) * step;
      const close = 75 + i * 0.2 + Math.sin(i / 3) * 5;
      return [start, `${close}`, `${close + 3}`, `${close - 1}`, `${close}`, "1", start + step - 1, "100", 4, "0.5", "50"];
    });
    candles.push([end, "9999", "9999", "9999", "9999", "1", end + step - 1, "1", 0, "0", "0"]);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(candles)));
    const asset = listing();
    const report = await evaluateAsset(asset, snapshotCriteria(asset, asset), {
      byId: new Map(), evidence: evidence("DefiLlama", doc),
    }, { status: "unreviewed", evidence: null });
    expect(report.criteria).toHaveLength(30);
    expect(new Set(report.criteria.map((c) => c.id)).size).toBe(30);
    expect(report.criteria.find((c) => c.id === "circulation")?.points).toBeNull();
    expect(report.criteria.find((c) => c.id === "tvl")?.points).toBeNull();
    expect(report.criteria.find((c) => c.id === "ema20")?.value).toBeLessThan(12);
    expect(report.levelsEvidence.observedAt).toBe(new Date(end).toISOString());
    expect(total(report.criteria)).toEqual({ score: report.score, assessed: 27 });
    expect(report.score).toBeLessThanOrEqual(270);
  });

  it("keeps missing and stale evidence out of scoring and blocks expired Sharia reviews", () => {
    expect(numeric("")).toBeNull();
    expect(numeric(null)).toBeNull();
    expect(numeric("0")).toBe(0);
    expect(total(snapshotCriteria(listing(true)))).toEqual({ score: 0, assessed: 0 });
    expect(shariaStatus("bitcoin", {
      bitcoin: { status: "approved", reviewer: "Review", url: doc, reviewedAt: "2022-01-01T00:00:00Z", validUntil: "2023-01-01T00:00:00Z" },
    })).toMatchObject({ status: "unreviewed", evidence: { stale: true } });
    expect(shariaStatus("bitcoin", null).status).toBe("unreviewed");
  });

  it("rejects mock market and depth readings while preserving valid zero supplier input", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    const provider = new MockProvider();
    expect((await dominance(provider)).metrics.every((m) => m.value === null)).toBe(true);
    expect((await liquidity(provider)).metrics.every((m) => m.value === null)).toBe(true);
    expect(metric("x", "label", "USD", 0, evidence("Exchange", doc)).value).toBe(0);
  });

  it("paginates the market and marks truncated results as partial without promoting them to the complete cache", async () => {
    vi.useFakeTimers();
    try {
      let fail = true;
      const fetchMarket = vi.fn(async (address: string) => {
        const page = new URL(address).searchParams.get("page");
        if (page === "2" && fail) return Response.json({ error: "quota" }, { status: 429, headers: { "retry-after": "30" } });
        const count = page === "1" ? 250 : 2;
        return Response.json(Array.from({ length: count }, (_, i) => ({ id: `${page}-${i}`, symbol: "a", name: "Asset" })));
      });
      vi.stubGlobal("fetch", fetchMarket);
      const first = marketUniverse();
      await vi.runAllTimersAsync();
      expect(await first).toMatchObject({ complete: false, pages: 1, note: expect.stringContaining("429") });
      fail = false;
      const next = marketUniverse();
      await vi.runAllTimersAsync();
      expect(await next).toMatchObject({ complete: true, pages: 2 });
      expect((await marketUniverse()).assets).toHaveLength(252);
      expect(fetchMarket).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses CoinGlass fields and the configured header for fund flows and complete daily liquidation intervals", async () => {
    vi.stubEnv("COINGLASS_API_KEY", "fixture-key");
    const now = Date.now();
    vi.stubGlobal("fetch", vi.fn(async (url: string, options: RequestInit) => {
      expect((options.headers as Record<string, string>)["CG-API-KEY"]).toBe("fixture-key");
      if (url.includes("/etf/")) return Response.json({ code: "0", data: [-10, 0, 5, 15, 20].map((flow_usd, i) => ({
        timestamp: now - (5 - i) * 86_400_000, flow_usd,
      })) });
      return Response.json({ code: "0", data: [
        { time: now - 87_000_000, aggregated_long_liquidation_usd: 10, aggregated_short_liquidation_usd: 11 },
        { time: now, aggregated_long_liquidation_usd: 100, aggregated_short_liquidation_usd: 110 },
      ] });
    }));
    expect((await etfs()).metrics.map((m) => m.value)).toEqual([20, 30, 20, 30]);
    expect((await liquidations()).metrics.map((m) => m.value)).toEqual([10, 11, 10, 11]);
  });

  it("uses CryptoPanic v2, keeps documented links and omits sentiment without votes", async () => {
    vi.stubEnv("CRYPTOPANIC_API_KEY", "fixture-key");
    vi.stubEnv("CRYPTOPANIC_API_PLAN", "developer");
    const fetchNews = vi.fn(async (url: string) => {
      expect(new URL(url).pathname).toBe("/api/developer/v2/posts/");
      const published_at = new Date().toISOString();
      return Response.json({ results: [
        { id: 1, title: "Article", published_at, url: "https://cryptopanic.com/example",
          original_url: "https://example.com/article", source: { title: "News" }, votes: { positive: 6, negative: 0 } },
        { id: 2, title: "Update", published_at, url: "https://example.com/update" },
        { id: 3, title: "Invalid link", published_at, url: "javascript:alert(1)" },
      ] });
    });
    vi.stubGlobal("fetch", fetchNews);
    expect(await new CryptoPanicClient().news()).toMatchObject([
      { id: "1", url: "https://example.com/article", sentiment: "positive" },
      { id: "2", url: "https://example.com/update", sentiment: undefined },
    ]);
  });

  it("compares matching units, providers and keys and renders full provenance", () => {
    const entry = (i: number, provider = "Exchange") => {
      const createdAt = new Date(Date.UTC(2026, 0, i)).toISOString();
      const source = evidence(provider, doc, createdAt, createdAt);
      const report: MarketReport = {
        version: 1, createdAt, kind: "liquidity", query: null, shariaOnly: false, verdict: "نتيجة",
        news: [], newsStatus: "", newsEvidence: source, coverage: null, assets: [],
        sections: [{ key: "liq", title: "السيولة", assessment: "قراءة", metrics: [metric("x", "اختبار", "USD", i, source)] }],
      };
      const info: ArchiveItem = { id: String(i), createdAt, kind: "liquidity", query: null, shariaOnly: false, verdict: "نتيجة", origin: "web" };
      return { report, info };
    };
    expect(compareReports(entry(1), entry(2)).metrics[0].delta).toBe(1);
    expect(compareReports(entry(1), entry(2, "Other")).metrics).toEqual([]);
    expect(() => compareReports(entry(1), entry(1))).toThrow();
    expect(reportText(entry(2).report)).toContain("2026-01-02 00:00 UTC");
    expect(reportText(entry(2).report)).toContain(doc);
  });

  it("accepts only an exact bearer secret of sufficient length", () => {
    const valid = "this-is-a-test-only-credential-long-enough";
    expect(botTokenMatches(`Bearer ${valid}`, valid)).toBe(true);
    expect(botTokenMatches(`Bearer ${valid} `, valid)).toBe(false);
    expect(botTokenMatches("Bearer short", "short")).toBe(false);
  });
});
