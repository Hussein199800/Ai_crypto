import { z } from "zod";
import { ALERTS_KEY, parseAlertStore } from "@/lib/alerts/local";
import { buildHoldings, tradeSchema, type Trade } from "@/lib/portfolio/ledger";
import { PORTFOLIO_KEY } from "@/lib/portfolio/store";

type Row = Record<string, unknown>;
interface Entry {
  key: string;
  label: string;
  count(value: unknown): number;
  /** يدمج النسخة مع الموجود دون حذف شيء منه، ويرمي خطأ إن تعذر الدمج */
  merge(current: unknown, incoming: unknown): unknown;
}

const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const length = (v: unknown) => rows(v).length;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null;

function union(accept: (v: unknown) => boolean, id: (v: unknown) => string | number, sort?: (a: unknown, b: unknown) => number) {
  return (current: unknown, incoming: unknown) => {
    const kept = rows(current);
    const seen = new Set(kept.filter(accept).map(id));
    const added = rows(incoming).filter((v) => {
      if (!accept(v) || seen.has(id(v))) return false;
      seen.add(id(v));
      return true;
    });
    const all = [...kept, ...added];
    return sort ? all.sort(sort) : all;
  };
}
const text = (pattern: RegExp) => union((v) => typeof v === "string" && pattern.test(v), (v) => v as string);
const newest = (date: (v: unknown) => unknown) => (a: unknown, b: unknown) => String(date(b)).localeCompare(String(date(a)));

const reportSchema = z.object({
  id: z.string().max(80), symbol: z.string().max(12), assetName: z.string(), createdAt: z.string().datetime(),
  recommendation: z.string(), score: z.number(), confidence: z.number(),
  data: z.object({ version: z.number(), overview: z.object({}).passthrough(), scoring: z.object({}).passthrough(), timeframes: z.array(z.unknown()) }).passthrough(),
});
const analysisSchema = z.object({
  info: z.object({ id: z.string().max(100), createdAt: z.string(), kind: z.string() }),
  report: z.object({ version: z.literal(1), sections: z.array(z.unknown()) }).passthrough(),
});
const snapshotSchema = z.object({ time: z.number(), total: z.number().nullable() });

export const DATA_ENTRIES: Entry[] = [
  {
    key: PORTFOLIO_KEY, label: "صفقات المحفظة", count: length,
    merge: (current, incoming) => {
      const merged = union((v) => tradeSchema.safeParse(v).success, (v) => (v as Trade).id)(current, incoming);
      // صفقات لا تستقيم معًا (بيع أكثر من المملوك) ترمي خطأ، فتبقى المحفظة الحالية كما هي
      buildHoldings(rows(merged).filter((v) => tradeSchema.safeParse(v).success) as Trade[]);
      return merged;
    },
  },
  { key: "cryptoscope:watchlist:v1", label: "المفضلة", count: length, merge: text(/^[A-Z0-9.]{1,12}$/) },
  {
    key: ALERTS_KEY, label: "التنبيهات", count: (v) => parseAlertStore(v).alerts.length,
    merge: (current, incoming) => {
      const a = parseAlertStore(current);
      const b = parseAlertStore(incoming);
      const byId = (v: unknown) => (v as Row).id as string;
      return { alerts: union(isRow, byId)(a.alerts, b.alerts), events: union(isRow, byId, newest((v) => (v as Row).createdAt))(a.events, b.events), checkedAt: a.checkedAt };
    },
  },
  {
    key: "cryptoscope:reports:v1", label: "تقارير الأصول", count: length,
    merge: union((v) => reportSchema.safeParse(v).success, (v) => (v as Row).id as string, newest((v) => (v as Row)?.createdAt)),
  },
  {
    key: "cryptoscope:intelligence:v1", label: "تحليلات السوق", count: length,
    merge: union((v) => analysisSchema.safeParse(v).success, (v) => ((v as Row).info as Row).id as string, newest((v) => ((v as Row)?.info as Row)?.createdAt)),
  },
  {
    key: "cryptoscope:snapshots:v1", label: "لقطات تاريخ السوق", count: length,
    merge: union((v) => snapshotSchema.safeParse(v).success, (v) => (v as { time: number }).time, (a, b) => (a as { time: number }).time - (b as { time: number }).time),
  },
  { key: "cryptoscope:tool-favorites:v1", label: "الأدوات المفضلة", count: length, merge: text(/^[a-z0-9-]{1,60}$/) },
];

const APP = "cryptoscope-ai";
const backupSchema = z.object({ app: z.literal(APP), version: z.literal(1), createdAt: z.string(), data: z.record(z.unknown()) });

type Store = Pick<Storage, "getItem" | "setItem">;
const parse = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function createBackup(store: Store, now = new Date()): string {
  const data: Row = {};
  for (const e of DATA_ENTRIES) {
    const value = parse(store.getItem(e.key));
    if (value != null) data[e.key] = value;
  }
  return JSON.stringify({ app: APP, version: 1, createdAt: now.toISOString(), data });
}

export function summarize(store: Store) {
  return DATA_ENTRIES.map((e) => {
    const raw = store.getItem(e.key);
    return { key: e.key, label: e.label, count: e.count(parse(raw)), bytes: raw ? raw.length * 2 : 0 };
  });
}

export interface RestoreResult {
  added: { label: string; count: number }[];
  failed: string[];
}

export function restoreBackup(store: Store, content: string): RestoreResult {
  const parsed = backupSchema.safeParse(parse(content));
  if (!parsed.success) throw new Error("الملف ليس نسخة احتياطية صالحة من CryptoScope AI.");
  const result: RestoreResult = { added: [], failed: [] };
  for (const e of DATA_ENTRIES) {
    const incoming = parsed.data.data[e.key];
    if (incoming == null) continue;
    const current = parse(store.getItem(e.key));
    try {
      const merged = e.merge(current, incoming);
      const count = e.count(merged) - e.count(current);
      if (count > 0) {
        store.setItem(e.key, JSON.stringify(merged));
        result.added.push({ label: e.label, count });
      } else if (e.count(current) === 0 && e.count(incoming) > 0) result.failed.push(e.label);
    } catch {
      result.failed.push(e.label);
    }
  }
  return result;
}
