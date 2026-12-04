import { describe, expect, it } from "vitest";
import { metricReading, sectionReading } from "@/components/intelligence/reading";
import { evidence, metric } from "@/lib/market-intelligence/observations";

const source = evidence("test", "https://example.org", "2026-01-01", "2026-01-01");
const liquidity = (value: number | null, stale = false) => ({
  key: "liquidity", title: "", assessment: "",
  metrics: [metric("stable-week", "", "%", value, { ...source, stale })],
});
describe("تفسير القراءات", () => {
  it("يربط حكم السيولة باتجاه القراءة، ويميز الصفر عن الغياب", () => {
    expect(sectionReading(liquidity(-0.37)).tone).toBe("caution");
    expect(sectionReading(liquidity(0.15)).tone).toBe("positive");
    expect(sectionReading(liquidity(0)).tone).toBe("context");
    expect(sectionReading(liquidity(null)).tone).toBe("muted");
    expect(sectionReading(liquidity(-0.37, true)).tone).toBe("muted");
  });
  it("يفسر الفرق بين معدلين بالنقاط المئوية", () => {
    expect(metricReading(metric("DGS10", "", "%", 4, source, undefined, 3.75))).toContain("0.25 نقطة مئوية");
  });
});
