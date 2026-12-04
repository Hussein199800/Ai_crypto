#!/usr/bin/env node
// فحص تباين الألوان (WCAG) من متغيرات src/app/globals.css في الوضعين.
// التشغيل: node scripts/check-contrast.mjs   (يفشل برمز 1 إن وُجد زوج تحت الحد)
import { readFileSync } from "node:fs";

const FILE = process.argv[2] ?? "src/app/globals.css";
const raw = readFileSync(FILE, "utf8");

/** يحذف كتل @media print حتى لا تُحسب ألوان الطباعة ضمن الوضع الداكن */
function stripPrint(src) {
  let out = "", i = 0;
  while (i < src.length) {
    const j = src.indexOf("@media print", i);
    if (j === -1) { out += src.slice(i); break; }
    out += src.slice(i, j);
    let depth = 0, k = src.indexOf("{", j);
    for (; k < src.length; k++) {
      if (src[k] === "{") depth++;
      else if (src[k] === "}" && --depth === 0) { k++; break; }
    }
    i = k;
  }
  return out;
}
const css = stripPrint(raw);

/** يستخرج متغيرات HSL من كتلة محددة مثل :root أو .dark */
function readBlock(selector) {
  const vars = {};
  const re = new RegExp(`(^|[\\s}])${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`, "gm");
  let m;
  while ((m = re.exec(css))) {
    for (const v of m[2].matchAll(/--([\w-]+)\s*:\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*;/g)) {
      vars[v[1]] = [Number(v[2]), Number(v[3]), Number(v[4])];
    }
  }
  return vars;
}

function toRgb([h, s, l]) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (fg, bg, alpha) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));

const SECTION = ["macro", "liquidity", "technical", "structure", "prediction", "risk", "opportunity", "positive", "negative"];
const PAIRS = [
  ["foreground", "background"], ["card-foreground", "card"], ["muted-foreground", "card"],
  ["muted-foreground", "muted"], ["primary-foreground", "primary"], ["secondary-foreground", "secondary"],
  ["destructive-foreground", "destructive"], ["accent-foreground", "accent"], ["primary", "card"],
];
const SOFT_ALPHA = { root: 0.1, dark: 0.16 };

let failed = 0;
function check(label, a, b, min) {
  const r = ratio(a, b);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${label.padEnd(58)} ${r.toFixed(2)} (≥ ${min})`);
}

for (const [mode, selector] of [["الفاتح", ":root"], ["الداكن", ".dark"]]) {
  const base = readBlock(":root");
  const vars = selector === ".dark" ? { ...base, ...readBlock(".dark") } : base;
  const get = (n) => (vars[n] ? toRgb(vars[n]) : null);
  console.log(`\n== الوضع ${mode} ==`);
  for (const [fg, bg] of PAIRS) {
    if (get(fg) && get(bg)) check(`${fg} على ${bg}`, get(fg), get(bg), 4.5);
  }
  const card = get("card"), page = get("background");
  const alpha = selector === ".dark" ? SOFT_ALPHA.dark : SOFT_ALPHA.root;
  for (const name of SECTION) {
    const c = get(`c-${name}`);
    if (!c) { console.log(`✗ المتغير --c-${name} غير معرّف`); failed++; continue; }
    check(`c-${name} نصاً على card`, c, card, 4.5);
    check(`c-${name} نصاً على خلفيته الخفيفة (${alpha})`, c, mix(c, card, alpha), 4.5);
    check(`c-${name} نصاً على background`, c, page, 4.5);
  }
}
console.log(failed ? `\nفشل ${failed} فحصاً` : "\nكل الفحوص نجحت");
process.exit(failed ? 1 : 0);
