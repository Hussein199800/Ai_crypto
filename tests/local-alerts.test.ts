import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALERTS_KEY, checkLocalAlerts, createLocalAlert, deleteLocalAlert, readAlertStore, type AlertSource } from "@/lib/alerts/local";
import type { AssetOverview, DominanceData } from "@/types/market";
import { dominanceFrom, makeCandles, meta, neutralGlobal, overview } from "./helpers";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  const target = new EventTarget();
  vi.stubGlobal("window", Object.assign(target, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } }));
});
afterEach(() => vi.unstubAllGlobals());

const source = (assets: AssetOverview[], over: Partial<AlertSource> = {}): AlertSource => ({
  getAssetsOverview: async (symbols) => assets.filter((a) => symbols.includes(a.symbol)),
  getOHLCV: async (_, tf) => { if (tf === "15m") throw new Error("offline"); return { candles: makeCandles({ n: 120, now: Date.now() }), meta: meta() }; },
  getDominanceData: async () => dominanceFrom(neutralGlobal()),
  ...over,
});
const sol = (price: number, over: Partial<AssetOverview> = {}) => overview(price, over);
const add = (over = {}) => createLocalAlert({ symbol: "SOL", type: "RESISTANCE_BREAK", threshold: 100, cooldownMinutes: 60, ...over });

describe("التنبيهات المحلية", () => {
  it("يطلق مرة واحدة عند اختراق السعر المحدد", async () => {
    add();
    expect((await checkLocalAlerts(source([sol(90)]))).fired).toHaveLength(0);
    expect((await checkLocalAlerts(source([sol(110)]))).fired).toHaveLength(1);
    expect((await checkLocalAlerts(source([sol(111)]))).fired).toHaveLength(0);
    expect(readAlertStore().events).toHaveLength(1);
  });

  it("يتجاهل السعر القديم والغائب ولا يسجل فحصًا مكتملًا", async () => {
    add({ type: "PRICE_MOVE", threshold: 5 });
    expect(await checkLocalAlerts(source([sol(90, { change24h: 20, meta: meta({ isStale: true }) })]))).toEqual({ fired: [], checked: false });
    expect(await checkLocalAlerts(source([]))).toEqual({ fired: [], checked: false });
    expect(readAlertStore().checkedAt).toBeNull();
  });

  it("ينتقل إلى المصدر البديل عند تعطل الأساسي", async () => {
    add({ type: "SUPPORT_BREAK", threshold: 1e9 });
    const backup = source([], { getAssetsOverview: async () => { throw new Error("429"); }, getOHLCV: async () => ({ candles: makeCandles({ n: 120, tf: "15m", now: Date.now() }), meta: meta() }) });
    expect((await checkLocalAlerts(backup)).checked).toBe(true);
    expect(readAlertStore().alerts[0].lastState).toBe("below");
  });

  it("يطلق تنبيه الهيمنة دون الحاجة إلى سعر", async () => {
    createLocalAlert({ symbol: "USDT.D", type: "USDT_D_RISE", cooldownMinutes: 60 });
    const d = (over: Partial<DominanceData>) => source([], { getDominanceData: async () => dominanceFrom(neutralGlobal(), over) });
    expect((await checkLocalAlerts(d({ usdtDominanceChange24h: 0.1 }))).fired).toHaveLength(0);
    expect((await checkLocalAlerts(d({ usdtDominanceChange24h: 0.3 }))).fired).toHaveLength(1);
  });

  it("لا يعيد تنبيهًا حُذف أثناء الفحص", async () => {
    const a = add();
    await checkLocalAlerts(source([sol(90)], { getAssetsOverview: async () => { deleteLocalAlert(a.id); return [sol(110)]; } }));
    expect(readAlertStore().alerts).toHaveLength(0);
    expect(readAlertStore().events).toHaveLength(0);
  });

  it("يرفض التكرار والمدخلات غير الصالحة ويتجاوز البيانات التالفة", () => {
    add();
    expect(() => add()).toThrow("مماثل");
    expect(() => add({ threshold: -1 })).toThrow("موجبة");
    store.set(ALERTS_KEY, '{"alerts":[{"id":1},null],"events":"x"}');
    expect(readAlertStore()).toEqual({ alerts: [], events: [], checkedAt: null });
  });
});
