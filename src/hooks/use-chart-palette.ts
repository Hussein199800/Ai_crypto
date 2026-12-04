"use client";
import { useTheme } from "next-themes";
import { useMemo } from "react";

const NAMES = ["macro", "liquidity", "technical", "structure", "prediction", "risk", "opportunity", "positive", "negative"] as const;
type Palette = Record<(typeof NAMES)[number], string> & { grid: string; text: string };

const FALLBACK: Palette = {
  macro: "#a39dff", liquidity: "#38bdf8", technical: "#2dd4bf", structure: "#c58df0", prediction: "#f58bb8",
  risk: "#f5a524", opportunity: "#a3d63f", positive: "#34d399", negative: "#f87171", grid: "#2a2c3a", text: "#c9cbe0",
};

/** يقرأ ألوان المفاهيم الفعلية من CSS ويتحدّث عند تبديل الثيم (للرسوم التي لا تفهم var()). */
export function useChartPalette(): Palette {
  const { resolvedTheme } = useTheme();
  return useMemo(() => {
    if (!resolvedTheme || typeof document === "undefined") return FALLBACK;
    const cs = getComputedStyle(document.documentElement);
    // Normalize to canvas-compatible RGB/hex for lightweight-charts.
    const ctx = document.createElement("canvas").getContext("2d");
    const read = (n: string) => {
      const color = `hsl(${cs.getPropertyValue(n).trim()})`;
      if (!ctx) return color;
      ctx.fillStyle = color;
      return ctx.fillStyle;
    };
    const out = { ...FALLBACK } as Palette;
    for (const n of NAMES) out[n] = read(`--c-${n}`);
    out.grid = read("--border");
    out.text = read("--muted-foreground");
    return out;
  }, [resolvedTheme]);
}
