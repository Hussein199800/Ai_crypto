import { z } from "zod";
import { alertCreateSchema } from "@/lib/validators";
import { readLocal, writeLocal } from "@/lib/client/local-data";
import { loadQuotes } from "@/lib/client/quotes";
import type { AssetOverview, DataMeta, DominanceData, OHLCV } from "@/types/market";
import { closedCandles } from "@/lib/timeframes";
import { evaluateAlert, type AlertContext } from "./evaluate";

/** تنبيهات النسخة الثابتة: محفوظة في المتصفح وتُفحص ما دام الموقع مفتوحًا */
export const ALERTS_KEY = "cryptoscope:alerts:v1";
export const MAX_LOCAL_ALERTS = 30;
const MAX_EVENTS = 30;

const alertSchema = z.object({
  id: z.string().min(1).max(60),
  symbol: alertCreateSchema.shape.symbol,
  type: alertCreateSchema.shape.type,
  threshold: z.number().positive().nullable(),
  cooldownMinutes: z.number().int().min(30).max(10_080),
  isActive: z.boolean(),
  lastTriggeredAt: z.string().nullable(),
  lastState: z.string().nullable(),
  createdAt: z.string(),
});
const eventSchema = z.object({ id: z.string(), alertId: z.string(), message: z.string().max(500), createdAt: z.string() });

export type LocalAlert = z.infer<typeof alertSchema>;
export type LocalAlertEvent = z.infer<typeof eventSchema>;
export interface AlertStore {
  alerts: LocalAlert[];
  events: LocalAlertEvent[];
  /** آخر فحص اكتمل بقراءات حديثة */
  checkedAt: string | null;
}

const valid = <T,>(schema: z.ZodType<T>, rows: unknown): T[] =>
  Array.isArray(rows) ? rows.flatMap((r) => { const p = schema.safeParse(r); return p.success ? [p.data] : []; }) : [];

export function parseAlertStore(raw: unknown): AlertStore {
  const r = (raw ?? {}) as Record<string, unknown>;
  return { alerts: valid(alertSchema, r.alerts), events: valid(eventSchema, r.events), checkedAt: typeof r.checkedAt === "string" ? r.checkedAt : null };
}

export const readAlertStore = () => parseAlertStore(readLocal(ALERTS_KEY));

function save(store: AlertStore) {
  if (!writeLocal(ALERTS_KEY, store)) throw new Error("تعذر الحفظ: مساحة تخزين المتصفح ممتلئة أو غير متاحة.");
}

export function createLocalAlert(input: unknown, id: string = crypto.randomUUID(), now = Date.now()): LocalAlert {
  const parsed = alertCreateSchema.safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const v = parsed.data;
  const store = readAlertStore();
  if (store.alerts.length >= MAX_LOCAL_ALERTS) throw new Error(`الحد الأقصى للتنبيهات ${MAX_LOCAL_ALERTS}`);
  if (store.alerts.some((a) => a.symbol === v.symbol && a.type === v.type && a.threshold === (v.threshold ?? null))) {
    throw new Error("يوجد تنبيه مماثل مفعّل لهذا الأصل");
  }
  const alert: LocalAlert = { id, symbol: v.symbol, type: v.type, threshold: v.threshold ?? null, cooldownMinutes: v.cooldownMinutes, isActive: true, lastTriggeredAt: null, lastState: null, createdAt: new Date(now).toISOString() };
  save({ ...store, alerts: [alert, ...store.alerts] });
  return alert;
}

export function deleteLocalAlert(id: string) {
  const store = readAlertStore();
  save({ ...store, alerts: store.alerts.filter((a) => a.id !== id) });
}

/** هل يحتاج التنبيه إلى الشموع اليومية، أم يكفيه السعر والهيمنة؟ */
export function needsCandles(a: Pick<LocalAlert, "type" | "threshold">): boolean {
  if (a.type === "EMA_CROSS" || a.type === "TREND_CHANGE") return true;
  return (a.type === "SUPPORT_BREAK" || a.type === "RESISTANCE_BREAK") && a.threshold == null;
}

/** نتيجة فحص المخزن الحالي بالقراءات المتاحة. الأصل الغائب قراءته لا يتغير تنبيهه. */
export function evaluateStore(store: AlertStore, contexts: Map<string, AlertContext>, now = Date.now()): { store: AlertStore; fired: LocalAlertEvent[] } {
  const fired: LocalAlertEvent[] = [];
  const at = new Date(now).toISOString();
  const alerts = store.alerts.map((a) => {
    const ctx = contexts.get(a.symbol);
    if (!a.isActive || !ctx) return a;
    const r = evaluateAlert({ ...a, lastTriggeredAt: a.lastTriggeredAt ? new Date(a.lastTriggeredAt) : null }, ctx, now);
    if (r.triggered && r.message) {
      fired.push({ id: `${a.id}:${now}`, alertId: a.id, message: r.message, createdAt: at });
      return { ...a, lastTriggeredAt: at, lastState: r.newState };
    }
    return r.newState === a.lastState ? a : { ...a, lastState: r.newState };
  });
  return { fired, store: { alerts, events: [...fired, ...store.events].slice(0, MAX_EVENTS), checkedAt: contexts.size ? at : store.checkedAt } };
}

export interface AlertSource {
  getAssetsOverview(symbols: string[]): Promise<AssetOverview[]>;
  getOHLCV(symbol: string, timeframe: "1d" | "15m"): Promise<{ candles: OHLCV[]; meta: DataMeta }>;
  getDominanceData(): Promise<DominanceData>;
}

/** القراءات القديمة تُستبعد حتى لا يُطلق تنبيه على سعر متأخر */
export async function collectContexts(alerts: LocalAlert[], source: AlertSource): Promise<Map<string, AlertContext>> {
  const active = alerts.filter((a) => a.isActive);
  const isDominance = (a: LocalAlert) => a.type === "BTC_D_CHANGE" || a.type === "USDT_D_RISE";
  const priced = [...new Set(active.filter((a) => !isDominance(a)).map((a) => a.symbol))];
  const [prices, dominance] = await Promise.all([
    priced.length ? loadQuotes(priced, () => source.getAssetsOverview(priced), (s) => source.getOHLCV(s, "15m")) : null,
    active.some(isDominance) ? source.getDominanceData().catch(() => null) : null,
  ]);
  const fresh = dominance && !dominance.meta.isStale ? dominance : null;
  const contexts = new Map<string, AlertContext>();
  const empty: AlertContext = {
    price: null, change24h: null, support1: null, resistance1: null, ema20: null, ema50: null, trend: "UNKNOWN",
    btcDominanceChange24h: fresh?.btcDominanceChange24h ?? null, usdtDominanceChange24h: fresh?.usdtDominanceChange24h ?? null,
  };
  if (fresh) for (const a of active.filter(isDominance)) contexts.set(a.symbol, empty);

  await Promise.all([...(prices?.quotes.values() ?? [])].filter((o) => !o.meta.isStale).map(async (o) => {
    const ctx: AlertContext = { ...empty, price: o.price, change24h: o.change24h };
    if (active.some((a) => a.symbol === o.symbol && needsCandles(a))) {
      const [{ computeIndicators, trendOf }, daily] = await Promise.all([import("@/lib/analysis/timeframe"), source.getOHLCV(o.symbol, "1d").catch(() => null)]);
      const candles = daily && !daily.meta.isStale ? closedCandles(daily.candles, "1d") : [];
      if (candles.length >= 50) {
        const c = computeIndicators(candles, "1d");
        Object.assign(ctx, { support1: c.supports[0]?.price ?? null, resistance1: c.resistances[0]?.price ?? null, ema20: c.ema20, ema50: c.ema50, trend: trendOf(c) });
      }
    }
    contexts.set(o.symbol, ctx);
  }));
  return contexts;
}

/** فحص واحد كامل. يعيد قراءة المخزن بعد الجلب حتى لا تضيع إضافة أو حذف حدثا أثناءه. */
export async function checkLocalAlerts(source: AlertSource): Promise<{ fired: LocalAlertEvent[]; checked: boolean }> {
  const { alerts } = readAlertStore();
  if (!alerts.length) return { fired: [], checked: false };
  const contexts = await collectContexts(alerts, source);
  if (!contexts.size) return { fired: [], checked: false };
  const result = evaluateStore(readAlertStore(), contexts);
  save(result.store);
  return { fired: result.fired, checked: true };
}
