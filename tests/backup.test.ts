import { describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "@/lib/client/backup";

function memory(initial: Record<string, unknown> = {}, full = false) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { if (full) throw new Error("quota"); map.set(k, v); },
    value: (k: string) => JSON.parse(map.get(k) ?? "null"),
  };
}
const W = "cryptoscope:watchlist:v1";
const P = "cryptoscope:portfolio:v1";
const trade = (id: string, side: string, quantity: number, date: string) => ({ id, symbol: "BTC", side, quantity, price: 10, fee: 0, date, createdAt: 1 });

describe("النسخة الاحتياطية", () => {
  it("تستعيد كل شيء في متصفح جديد", () => {
    const source = memory({ [W]: ["BTC", "ETH"], [P]: [trade("a", "buy", 1, "2026-01-01")] });
    const target = memory();
    restoreBackup(target, createBackup(source));
    expect(target.value(W)).toEqual(["BTC", "ETH"]);
    expect(target.value(P)).toEqual(source.value(P));
  });

  it("تضيف الناقص دون حذف الموجود أو تكراره", () => {
    const target = memory({ [W]: ["SOL", "BTC"] });
    expect(restoreBackup(target, createBackup(memory({ [W]: ["BTC", "ETH"] }))).added).toEqual([{ label: "المفضلة", count: 1 }]);
    expect(target.value(W)).toEqual(["SOL", "BTC", "ETH"]);
  });

  it("ترفض صفقات لا تستقيم مع المحفظة وتبقيها كما هي", () => {
    const mine = [trade("a", "buy", 1, "2026-01-01")];
    const target = memory({ [P]: mine });
    expect(restoreBackup(target, createBackup(memory({ [P]: [trade("b", "sell", 5, "2026-01-02")] }))).failed).toEqual(["صفقات المحفظة"]);
    expect(target.value(P)).toEqual(mine);
  });

  it("تبلغ عن امتلاء التخزين", () => {
    expect(restoreBackup(memory({}, true), createBackup(memory({ [W]: ["BTC"] }))).failed).toEqual(["المفضلة"]);
  });

  it("تتجاهل المفاتيح الغريبة والعناصر التالفة وترفض الملفات الأخرى", () => {
    const target = memory();
    restoreBackup(target, JSON.stringify({ app: "cryptoscope-ai", version: 1, createdAt: "x", data: { theme: "evil", [W]: ["BTC", 5, "<b>"] } }));
    expect(target.value("theme")).toBeNull();
    expect(target.value(W)).toEqual(["BTC"]);
    for (const bad of ["", "[]", "{}", '{"app":"other"}']) expect(() => restoreBackup(target, bad)).toThrow("نسخة احتياطية");
  });
});
