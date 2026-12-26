import { describe, expect, it } from "vitest";
import { loadQuotes, quoteFromCandles } from "@/lib/client/quotes";
import { makeCandles, meta, overview } from "./helpers";

const now = Date.now();
const candles = makeCandles({ n: 120, tf: "15m", now });

describe("المصدر البديل للأسعار", () => {
  it("يحسب تغير 24 ساعة من الشموع ويرفض القديمة", () => {
    const q = quoteFromCandles("SOL", candles, meta(), now)!;
    expect(q.price).toBe(candles.at(-1)!.close);
    const ref = candles.filter((c) => Math.abs(c.time + 900_000 - (now - 86_400_000)) <= 1_800_000).map((c) => (q.price / c.close - 1) * 100);
    expect(ref.some((r) => Math.abs(r - q.change24h!) < 1e-9)).toBe(true);
    expect(quoteFromCandles("SOL", candles, meta(), now + 3_600_000)).toBeNull();
    expect(quoteFromCandles("SOL", [], meta(), now)).toBeNull();
  });

  it("يستخدم البديل للغائب فقط", async () => {
    const asked: string[] = [];
    const { quotes } = await loadQuotes(["SOL", "BTC", "USDT"], async () => [overview(50)], async (s) => { asked.push(s); return { candles, meta: meta({ source: "Binance" }) }; });
    expect(asked).toEqual(["BTC"]);
    expect(quotes.get("SOL")!.price).toBe(50);
    expect(quotes.get("BTC")!.meta.source).toBe("Binance");
    expect(quotes.has("USDT")).toBe(false);
  });

  it("يبقي السعر القديم موسومًا إن تعطل المصدران", async () => {
    const { quotes } = await loadQuotes(["SOL"], async () => [overview(50, { meta: meta({ isStale: true }) })], async () => { throw new Error("offline"); });
    expect(quotes.get("SOL")).toMatchObject({ price: 50, meta: { isStale: true } });
  });
});
