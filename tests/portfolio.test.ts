import { describe, expect, it } from "vitest";
import { buildHoldings, OversoldError, valuePortfolio, type Trade } from "@/lib/portfolio/ledger";
import { parseAmount } from "@/lib/client/local-data";

let n = 0;
const trade = (side: Trade["side"], quantity: number, price: number, date: string, over: Partial<Trade> = {}): Trade => ({ id: `t${++n}`, symbol: "BTC", side, quantity, price, fee: 0, date, createdAt: n, ...over });
const quotes = (rows: Record<string, [number | null, number | null]>) => new Map(Object.entries(rows).map(([k, [price, change24h]]) => [k, { price, change24h }]));

describe("المحفظة", () => {
  it("يحسب متوسط التكلفة والربح المحقق بعد الرسوم", () => {
    const [h] = buildHoldings([trade("buy", 1, 100, "2026-01-01", { fee: 10 }), trade("buy", 1, 200, "2026-01-02"), trade("sell", 1, 300, "2026-01-03", { fee: 5 })]);
    expect(h).toMatchObject({ quantity: 1, cost: 155, averageCost: 155, realized: 140 });
  });

  it("يرتب الصفقات بالتاريخ لا بترتيب الإدخال", () => {
    const sell = trade("sell", 1, 50, "2026-02-01");
    expect(buildHoldings([sell, trade("buy", 1, 40, "2026-01-01")])[0].realized).toBe(10);
  });

  it("يرفض بيع ما لم يكن مملوكًا في تاريخه", () => {
    expect(() => buildHoldings([trade("buy", 1, 40, "2026-02-01"), trade("sell", 1, 50, "2026-01-01")])).toThrow(OversoldError);
  });

  it("يغلق المركز رغم فروق التقريب العشري", () => {
    const [h] = buildHoldings([trade("buy", 0.1, 10, "2026-01-01"), trade("buy", 0.2, 10, "2026-01-02"), trade("sell", 0.3, 10, "2026-01-03")]);
    expect(h.quantity).toBe(0);
    expect(h.cost).toBe(0);
  });

  it("لا يحسب المركز بلا سعر خسارةً كاملة", () => {
    const s = valuePortfolio([trade("buy", 2, 100, "2026-01-01"), trade("buy", 5, 10, "2026-01-01", { symbol: "SOL" })], quotes({ BTC: [150, 50], SOL: [null, null] }));
    expect(s).toMatchObject({ value: 300, cost: 200, profit: 100, profitPct: 50, unpriced: ["SOL"] });
    expect(s.change24h).toBeCloseTo(50);
    expect(s.positions[0].share).toBe(100);
  });

  it("يعيد غير متاح عند غياب كل الأسعار", () => {
    expect(valuePortfolio([trade("buy", 2, 100, "2026-01-01")], quotes({}))).toMatchObject({ value: null, profit: null, change24h: null });
  });
});

describe("parseAmount", () => {
  it.each([["١٢٫٥", 12.5], ["۳", 3], ["1,250.75", 1250.75], ["٬١٬٠٠٠", 1000], [".5", 0.5]])("%s", (text, value) => expect(parseAmount(text)).toBe(value));
  it.each(["", "abc", "-1", "1.2.3", "1e5"])("يرفض %s", (text) => expect(parseAmount(text)).toBeNull());
});
