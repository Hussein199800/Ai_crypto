import { afterEach, describe, expect, it, vi } from "vitest";
import { compareReports } from "@/lib/market-intelligence/compare";
import { analyseMarket } from "@/lib/market-intelligence/engine";
import { reportPdfDocument } from "@/lib/market-intelligence/pdf-document";
import { reportText } from "@/lib/market-intelligence/format";
import { predictionMarkets } from "@/lib/market-intelligence/predictions";
import type { Evidence, MarketReport } from "@/lib/market-intelligence/types";
import { MockProvider } from "@/lib/providers/mock";

const source: Evidence = {
  provider: "Source & book", url: "https://example.com/metric?sector=1&time=2",
  observedAt: null, fetchedAt: "2026-01-02T09:00:00Z",
};

afterEach(() => vi.unstubAllGlobals());

function report(): MarketReport {
  return {
    version: 1, createdAt: "2026-01-02T09:00:00Z", kind: "liquidity", query: null, shariaOnly: false,
    verdict: "الخلاصة التجريبية", coverage: null, assets: [], news: [], newsEvidence: source, newsStatus: "",
    sections: [{
      key: "liquidity", title: "السيولة", assessment: "لقطة قصيرة",
      metrics: [
        { key: "test", label: "<script>alert(1)</script>", value: 1234, unit: "USD", previous: 1000, evidence: source },
        { key: "unknown", label: "قراءة ناقصة", unit: "USD", value: null, evidence: { ...source, stale: true } },
      ],
    }],
  };
}

describe("readable market PDFs", () => {
  it("uses a summary, linked sections and cited tables while keeping older reports readable", () => {
    const html = reportPdfDocument(report());
    expect(html).toContain('<html dir="rtl" lang="ar">');
    expect(html.indexOf("الخلاصة التجريبية")).toBeLessThan(html.indexOf('id="section-1"'));
    expect(html).toContain('href="#section-1"');
    expect(html).toContain('href="#source-1"');
    expect(html).toContain('id="source-1"');
    expect(html).toContain("1,234 USD");
    expect(html).toContain("1,000 USD");
    expect(html).toContain("غير متاح");
    expect(html).toContain("قديمة");
    expect(html).toContain("2026-01-02 09:00 UTC");
    expect(html).toContain("https://example.com/metric?sector=1&amp;time=2");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('href="#assets"');
    expect(html).not.toContain("تحليل السوق الشامل");
  });
});

describe("prediction markets", () => {
  const close = () => new Date(Date.now() + 8 * 3_600_000).toISOString();
  const poly = () => ({
    slug: "daily-threshold", question: "Will it close above the given level?", active: true, closed: false,
    endDate: close(), outcomes: '["Yes","No"]', bestBid: 0.53, bestAsk: 0.57,
    liquidityNum: 12_500, volume24hr: 190,
  });
  const kalshi = () => ({
    ticker: "MARKET-KEY", event_ticker: "EVENT-KEY", market_type: "binary", status: "active",
    title: "Will the market close at this level?", yes_sub_title: "$70,000 or above", close_time: close(),
    yes_bid_dollars: "0.61", yes_ask_dollars: "0.65", volume_24h_fp: "250.2", liquidity_dollars: null,
  });

  it("uses two-sided quotes, preserves units and only compares the same contract", async () => {
    const fakeFetch = vi.fn(async (address: string) => {
      const url = new URL(address);
      if (url.searchParams.get("tag_slug") === "fed-rates") return Response.json([
        { slug: "federal-reserve", markets: [{ ...poly(), slug: "fed-rate-target", question: "Will the Fed raise its target rate?" }] },
      ]);
      if (url.hostname.endsWith("polymarket.com")) return Response.json([
        { slug: "threshold-event", markets: [poly(), { ...poly(), slug: "illiquid-market", liquidityNum: 0, volume24hr: 9999 },
          { ...poly(), slug: "wide-quote-market", bestAsk: 0.95 }, { ...poly(), slug: "expired-market", endDate: "2020-01-01" }] },
      ]);
      if (url.searchParams.get("series_ticker") === "KXFEDDECISION") return Response.json({ markets: [] });
      if (url.searchParams.get("series_ticker") === "KXETHD") return new Response(null, { status: 503 });
      return Response.json({ markets: [kalshi(), { ...kalshi(), ticker: "ONE-SIDED", yes_bid_dollars: "0.00" }] });
    });
    vi.stubGlobal("fetch", fakeFetch);
    const result = await analyseMarket(new MockProvider(), { kind: "predictions", shariaOnly: false });
    expect(result.sections).toHaveLength(2);
    expect(fakeFetch).toHaveBeenCalledTimes(6);
    expect(result.assets).toEqual([]);
    const [polymarket, kalshiSection] = result.sections;
    expect(polymarket.metrics).toHaveLength(2);
    expect(polymarket.metrics[1].note).toContain("فائدة فدرالية");
    expect(polymarket.metrics[0]).toMatchObject({
      key: "prediction-polymarket-daily-threshold", value: 55,
      evidence: { provider: "Polymarket", observedAt: null, fetchedAt: expect.any(String) },
      prediction: { yesBidPct: 53, volumeUnit: "USD", liquidityUsd: 12500 },
    });
    expect(polymarket.metrics[0].prediction?.yesAskPct).toBeCloseTo(57);
    const previous = structuredClone(result);
    previous.sections[0].metrics[0].prediction!.closesAt = "2021-01-01T10:00:00Z";
    const saved = (value: MarketReport, id: string, createdAt: string) => ({
      info: { id, createdAt, kind: value.kind, query: value.query, origin: "web", shariaOnly: false, verdict: value.verdict },
      report: value,
    });
    const comparison = compareReports(saved(result, "new", "2026-02-02"), saved(previous, "old", "2026-02-01"));
    expect(comparison.metrics.map((m) => m.key)).toEqual(["prediction-polymarket-fed-rate-target", "prediction-kalshi-MARKET-KEY"]);
    expect(kalshiSection.assessment).toContain("تعذّر جلب بعض السلاسل");
    expect(kalshiSection.metrics[0]).toMatchObject({
      value: 63, prediction: { volumeUnit: "عقد", volume24h: 250.2, liquidityUsd: null },
    });
    expect(reportText(result)).toContain("250.2 عقد");
    expect(reportPdfDocument(result)).toContain("السيولة المنشورة");
    expect(reportPdfDocument(result, "", true)).toContain("بيانات اصطناعية للمعاينة");
  });

  it("marks transport failure and missing quotes without manufacturing a percentage", async () => {
    vi.stubGlobal("fetch", vi.fn(async (address: string) => address.includes("polymarket.com")
      ? new Response(null, { status: 429 }) : Response.json({ markets: [] })));
    const [polymarket, kalshiSection] = await predictionMarkets();
    expect(polymarket.metrics[0]).toMatchObject({ value: null, evidence: { fetchedAt: null } });
    expect(kalshiSection.metrics[0]).toMatchObject({ value: null, evidence: { fetchedAt: expect.any(String) } });
    expect(kalshiSection.assessment).toContain("لم تتوفر عقود");
  });
});
