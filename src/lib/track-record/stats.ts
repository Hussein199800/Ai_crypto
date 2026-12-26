import type { Recommendation } from "@/types/analysis";

/** نتيجة تشغيل المحرك في تاريخ سابق، وما حدث للسعر بعده. العوائد بالنسبة المئوية. */
export interface Sample {
  time: number;
  symbol: string;
  score: number;
  recommendation: Recommendation;
  r7: number | null;
  r30: number | null;
}

export type Stance = "positive" | "neutral" | "negative";
export type Window = "r7" | "r30";

export interface GroupStats {
  key: string;
  count: number;
  mean: number | null;
  median: number | null;
  /** نسبة الحالات التي ارتفع فيها السعر */
  upRate: number | null;
  /** متوسط المجموعة ناقص متوسط كل الحالات (نقاط مئوية) */
  edge: number | null;
  /** مجال ثقة 95% للفارق */
  edgeRange: [number, number] | null;
}

export interface WindowStats {
  baseline: GroupStats;
  stances: GroupStats[];
  bands: GroupStats[];
  years: { year: number; count: number; baseline: number; positive: number | null; negative: number | null }[];
}

export interface TrackRecord {
  generatedAt: string;
  from: string;
  to: string;
  symbols: string[];
  samples: number;
  windows: Record<Window, WindowStats>;
}

const POSITIVE: Recommendation[] = ["POSSIBLE_BUY", "GRADUAL_BUY"];
const NEGATIVE: Recommendation[] = ["REDUCE_RISK", "NO_BUY", "POSSIBLE_SELL"];

export function stanceOf(recommendation: Recommendation): Stance {
  if (POSITIVE.includes(recommendation)) return "positive";
  return NEGATIVE.includes(recommendation) ? "negative" : "neutral";
}

export const SCORE_BANDS = [
  { key: "0-29", min: 0, max: 29 },
  { key: "30-44", min: 30, max: 44 },
  { key: "45-64", min: 45, max: 64 },
  { key: "65-79", min: 65, max: 79 },
  { key: "80-100", min: 80, max: 100 },
];

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const round = (v: number) => Math.round(v * 100) / 100;

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** مولد حتمي لتكرار النتيجة نفسها عند إعادة الحساب */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BLOCK_MS = 35 * 86_400_000;
const ROUNDS = 1000;
/** أقل من هذا لا يُحسب له مجال ثقة */
export const MIN_GROUP = 30;

/**
 * مجال ثقة للفارق بإعادة سحب كتل زمنية من خمسة أسابيع. العملات تتحرك معًا والنوافذ متداخلة،
 * فمعاملة كل حالة كأنها مستقلة تعطي ثقة زائفة.
 */
export function edgeRange(samples: { time: number; value: number; member: boolean }[]): [number, number] | null {
  const blocks = new Map<number, [number, number, number, number]>();
  for (const s of samples) {
    const key = Math.floor(s.time / BLOCK_MS);
    const b = blocks.get(key) ?? [0, 0, 0, 0];
    b[0] += s.value;
    b[1] += 1;
    if (s.member) {
      b[2] += s.value;
      b[3] += 1;
    }
    blocks.set(key, b);
  }
  const list = [...blocks.values()];
  if (list.length < 10) return null;
  const next = random(20261226);
  const edges: number[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    const total = [0, 0, 0, 0];
    for (let j = 0; j < list.length; j++) {
      const b = list[Math.floor(next() * list.length)];
      for (let k = 0; k < 4; k++) total[k] += b[k];
    }
    if (total[3]) edges.push(total[2] / total[3] - total[0] / total[1]);
  }
  if (edges.length < ROUNDS * 0.9) return null;
  edges.sort((a, b) => a - b);
  return [round(edges[Math.floor(edges.length * 0.025)]), round(edges[Math.floor(edges.length * 0.975)])];
}

export function windowStats(all: Sample[], window: Window): WindowStats {
  const rows = all.flatMap((s) => (s[window] == null ? [] : [{ ...s, value: s[window] }]));
  const base = rows.length ? mean(rows.map((r) => r.value)) : null;
  const group = (key: string, test: (r: Sample) => boolean, isBaseline = false): GroupStats => {
    const values = rows.filter(test).map((r) => r.value);
    if (!values.length || base == null) return { key, count: 0, mean: null, median: null, upRate: null, edge: null, edgeRange: null };
    const m = mean(values);
    return {
      key,
      count: values.length,
      mean: round(m),
      median: round(median(values)),
      upRate: round((values.filter((v) => v > 0).length / values.length) * 100),
      edge: isBaseline ? null : round(m - base),
      edgeRange: isBaseline || values.length < MIN_GROUP ? null : edgeRange(rows.map((r) => ({ time: r.time, value: r.value, member: test(r) }))),
    };
  };
  const years = [...new Set(rows.map((r) => new Date(r.time).getUTCFullYear()))].sort((a, b) => a - b);
  return {
    baseline: group("all", () => true, true),
    stances: (["positive", "neutral", "negative"] as const).map((k) => group(k, (r) => stanceOf(r.recommendation) === k)),
    bands: SCORE_BANDS.map((b) => group(b.key, (r) => r.score >= b.min && r.score <= b.max)),
    years: years.map((year) => {
      const inYear = rows.filter((r) => new Date(r.time).getUTCFullYear() === year);
      const of = (k: Stance) => {
        const v = inYear.filter((r) => stanceOf(r.recommendation) === k).map((r) => r.value);
        return v.length ? round(mean(v)) : null;
      };
      return { year, count: inYear.length, baseline: round(mean(inYear.map((r) => r.value))), positive: of("positive"), negative: of("negative") };
    }),
  };
}

export type Verdict = "supported" | "opposite" | "unproven";

/** هل تدعم البيانات فائدة الإشارة؟ لا ندّعي أفضلية إلا إذا ابتعد مجال الثقة كاملًا عن الصفر. */
export function verdictOf(group: GroupStats): Verdict {
  const range = group.edgeRange;
  if (!range || (range[0] <= 0 && range[1] >= 0)) return "unproven";
  const expected = group.key === "negative" ? -1 : 1;
  return Math.sign(range[0]) === expected ? "supported" : "opposite";
}
