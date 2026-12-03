import { afterEach, describe, expect, it, vi } from "vitest";
import { analyseMarket } from "@/lib/market-intelligence/engine";
import { buildReportBrief } from "@/lib/market-intelligence/report-brief";
import { publishedNews, publicStatements } from "@/lib/market-intelligence/publications";
import { oldBitcoinActivity } from "@/lib/market-intelligence/bitcoin-activity";
import { synthesise } from "@/lib/market-intelligence/synthesis";
import { reportPdfDocument } from "@/lib/market-intelligence/pdf-document";
import { reportText } from "@/lib/market-intelligence/format";
import type { Evidence, MarketReport } from "@/lib/market-intelligence/types";
import { MockProvider } from "@/lib/providers/mock";

const source = (): Evidence => ({
  provider: "Public source", url: "https://example.com/data", observedAt: new Date().toISOString(), fetchedAt: new Date().toISOString(),
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("evidence-based market methodology", () => {
  it("uses the top-down order, marks empty layers and gives one verification step", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const report = await analyseMarket(new MockProvider(), { kind: "liquidity", shariaOnly: false }, { browser: true });
    expect(report.sections.slice(0, 2).map((s) => s.key)).toEqual(["macro", "liquidity"]);
    expect(report.sections.at(-1)?.key).toBe("dominance");
    expect(report.sections[0].metrics.map((m) => m.key)).toEqual(expect.arrayContaining(["DGS5", "DGS10", "DGS30", "SP500", "VIXCLS"]));
    expect(report.sections.at(-1)?.metrics.map((m) => m.key)).toEqual(expect.arrayContaining(["total-2", "total-3", "btc-share", "usdt-share"]));
    expect(report.brief?.quality).toBe("محدودة");
    expect(reportText(report)).toContain("الخطوة التالية");
    expect(reportPdfDocument(report)).toContain('id="next-step"');
  });

  it("does not count missing or stale data as supporting confidence", () => {
    const evidence = source();
    const keys = ["DGS10", "SP500", "VIXCLS", "stable-week", "market-change", "btc-share", "usdt-share"];
    const sections = [{ key: "fixtures", title: "", assessment: "", metrics: keys.map((key) => ({ key, label: key, unit: "%", value: 1, evidence })) }];
    expect(buildReportBrief("market", sections, [], null, false)?.quality).toBe("جيدة");
    const fresh = new Set(["DGS10", "SP500", "BTC"]);
    sections[0].metrics = sections[0].metrics.map((m) => fresh.has(m.key) ? m : { ...m, evidence: { ...m.evidence, stale: true } });
    expect(buildReportBrief("market", sections, [], null, false)?.quality).toBe("محدودة");
  });

  it("uses public publisher stories and Telegram posts with original timestamps and canonical links", async () => {
    vi.stubEnv("MARKET_TELEGRAM_CHANNELS", "sample_crypto, SAMPLE_crypto, https://bad.test");
    vi.stubEnv("MARKET_X_BEARER_TOKEN", "");
    vi.stubEnv("COINMARKETCAP_API_KEY", "");
    const now = new Date();
    vi.stubGlobal("fetch", vi.fn(async (address: string) => {
      if (address.includes("t.me")) return new Response(`<div class="tgme_channel_info_header_title">Sample</div>
        <div class="tgme_widget_message" data-post="sample_crypto/123">
        <time datetime="${now.toISOString()}"></time><div class="tgme_widget_message_text">Bitcoin context</div></div>
        <div class="tgme_widget_message" data-post="other/321"><time datetime="${now.toISOString()}"></time>
        <div class="tgme_widget_message_text">Not from the configured channel</div></div>`);
      return new Response(`<rss><channel><item><title>Market context</title><link>https://example.com/story</link>
        <pubDate>${now.toUTCString()}</pubDate></item></channel></rss>`);
    }));
    const published = await publishedNews();
    expect(published.items).toHaveLength(3);
    const updates = await publicStatements();
    expect(updates[0].items).toHaveLength(1);
    expect(updates[0].items[0].evidence.url).toMatch(/t\.me\/sample_crypto\/123$/i);
    expect(updates[0].items[0].evidence.observedAt).toBe(now.toISOString());
    expect(updates[1].status.state).toBe("notConfigured");
  });

  it("checks Bitcoin funding age and preserves both the spending and funding references", async () => {
    const txid = "f".repeat(64), prev = "a".repeat(64), hash = "b".repeat(64);
    const current = Math.floor(Date.now() / 1000) - 60;
    const funding = current - 400 * 86_400;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/blocks")) return Response.json([{ id: hash, timestamp: current }]);
      if (url.includes("/block/")) return Response.json([{
        txid, status: { confirmed: true, block_time: current },
        vin: [{ txid: prev, is_coinbase: false, prevout: { value: 2_500_000_000 } }],
      }]);
      return Response.json({ status: { confirmed: true, block_time: funding } });
    }));
    const result = await oldBitcoinActivity();
    expect(result.metrics[0]).toMatchObject({
      value: 25, unit: "BTC", evidence: { url: `https://mempool.space/tx/${txid}` },
      inputs: [{ url: `https://mempool.space/tx/${prev}` }],
    });
    expect(result.metrics[0].note).toContain("400");
  });

  it("accepts only model hypotheses tied to real evidence identifiers and drops invented numbers", async () => {
    vi.stubEnv("MARKET_SYNTHESIS_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "fixture-key");
    const evidence = source();
    const report: MarketReport = { version: 1, createdAt: new Date().toISOString(), kind: "market", query: null,
      sections: [], assets: [], coverage: null, verdict: "", shariaOnly: false,
      news: [{ title: "Headline appeared", evidence }], newsStatus: "", newsEvidence: evidence };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ hypotheses: [
        { interpretation: "إشارة ممكنة من الخبر المنشور", check: "انتظر تحديث مصدر مستقل", refs: ["E1"] },
        { interpretation: "السعر سيتحرك بمقدار 500", check: "انتظر تحديث مصدر مستقل", refs: ["E1"] },
        { interpretation: "مصدر غير موجود في التقرير", check: "انتظر تحديث مصدر مستقل", refs: ["E9"] },
      ] }) }] } }],
    })));
    expect((await synthesise(report))?.hypotheses).toEqual([
      { interpretation: "إشارة ممكنة من الخبر المنشور", check: "انتظر تحديث مصدر مستقل", sources: [evidence] },
    ]);
  });
});
