import { describe, expect, it } from "vitest";
import published from "@/data/track-record.json";
import { median, stanceOf, verdictOf, windowStats, type Sample } from "@/lib/track-record/stats";
import { rng } from "./helpers";

const DAY = 86_400_000;
/** 200 أسبوع × 4 عملات. `edge` يضاف إلى عائد الإشارة الإيجابية */
function samples(edge: number, shared = 0): Sample[] {
  const r = rng(7);
  return Array.from({ length: 200 }, (_, week) => {
    const market = (r() - 0.5) * shared;
    return Array.from({ length: 4 }, (_, i): Sample => {
      const buy = i === 0;
      const value = (r() - 0.5) * 4 + market + (buy ? edge : 0);
      return { time: Date.UTC(2023, 0, 2) + week * 7 * DAY, symbol: `S${i}`, score: buy ? 70 : 50, recommendation: buy ? "GRADUAL_BUY" : "NEUTRAL", r7: value, r30: null };
    });
  }).flat();
}

describe("سجل الأداء", () => {
  it("يثبت فارقًا حقيقيًا ولا يدّعيه من ضوضاء", () => {
    expect(verdictOf(windowStats(samples(3), "r7").stances[0])).toBe("supported");
    expect(verdictOf(windowStats(samples(-3), "r7").stances[0])).toBe("opposite");
    expect(verdictOf(windowStats(samples(0, 20), "r7").stances[0])).toBe("unproven");
  });

  it("يستبعد الحالات التي لم يكتمل عائدها", () => {
    expect(windowStats(samples(1), "r30").baseline).toMatchObject({ count: 0, mean: null });
  });

  it("يصنف التوصيات ويحسب الوسيط", () => {
    expect([stanceOf("POSSIBLE_BUY"), stanceOf("NO_BUY"), stanceOf("NEUTRAL")]).toEqual(["positive", "negative", "neutral"]);
    expect([median([3, 1, 2]), median([4, 1, 2, 3])]).toEqual([2, 2.5]);
  });

  it("الملف المنشور متسق داخليًا", () => {
    for (const w of [published.windows.r7, published.windows.r30]) {
      expect(w.stances.reduce((s, g) => s + g.count, 0)).toBe(w.baseline.count);
      expect(w.bands.reduce((s, g) => s + g.count, 0)).toBe(w.baseline.count);
    }
    expect(published.windows.r7.baseline.count).toBeLessThanOrEqual(published.samples);
  });
});
