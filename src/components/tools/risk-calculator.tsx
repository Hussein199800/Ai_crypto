"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/formatters";

/** حاسبة حجم المركز: المخاطرة الثابتة من رأس المال ÷ المسافة إلى الوقف */
export function RiskCalculator({ defaults }: { defaults?: { entry?: number; stop?: number; target?: number } }) {
  const [capital, setCapital] = useState("");
  const [riskPct, setRiskPct] = useState("");
  const [enteredPrice, setEntry] = useState<string>();
  const [enteredStop, setStop] = useState<string>();
  const [enteredTarget, setTarget] = useState<string>();
  const entry = enteredPrice ?? defaultText(defaults?.entry);
  const stop = enteredStop ?? defaultText(defaults?.stop);
  const target = enteredTarget ?? defaultText(defaults?.target);

  const r = useMemo(() => {
    const c = Number(capital);
    const rp = Number(riskPct);
    const e = Number(entry);
    const s = Number(stop);
    const t = Number(target);
    if (![c, rp, e, s, t].every(Number.isFinite) || !(c > 0 && rp > 0 && rp <= 100 && e > 0 && s > 0) || e === s) return null;
    const riskAmount = c * (rp / 100);
    const perUnit = Math.abs(e - s);
    const qty = riskAmount / perUnit;
    const notional = qty * e;
    const long = e > s;
    const rr = t > 0 ? (long ? (t - e) / perUnit : (e - t) / perUnit) : null;
    const leverage = notional / c;
    if (![riskAmount, qty, notional, leverage, rr ?? 0].every(Number.isFinite)) return null;
    return { riskAmount, qty, notional, leverage, rr, long };
  }, [capital, riskPct, entry, stop, target]);

  const field = (id: string, label: string, value: string, set: (v: string) => void, max?: number) => (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input id={id} type="number" inputMode="decimal" min="0" max={max} step="any" dir="ltr" value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );

  return (
    <div className="pt-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {field("rc-capital", "رأس المال", capital, setCapital)}
        {field("rc-risk", "المخاطرة %", riskPct, setRiskPct, 100)}
        {field("rc-entry", "سعر الدخول", entry, setEntry)}
        {field("rc-stop", "وقف الخسارة", stop, setStop)}
        {field("rc-target", "الهدف (اختياري)", target, setTarget)}
      </div>
      {r ? (
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
          <Out label="الاتجاه" value={r.long ? "شراء (Long)" : "بيع (Short)"} />
          <Out label="المبلغ المعرّض للخسارة" value={formatNumber(r.riskAmount, 2)} />
          <Out label="الكمية" value={formatNumber(r.qty, 6)} />
          <Out label="قيمة المركز" value={`${formatNumber(r.notional, 2)}${r.leverage > 1 ? ` (رافعة ${formatNumber(r.leverage, 1)}x)` : ""}`} warn={r.leverage > 1} />
          <Out label="العائد / المخاطرة" value={r.rr === null ? "—" : `${formatNumber(r.rr, 2)}R`} warn={r.rr !== null && r.rr < 1.5} />
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">أدخل رأس المال ونسبة مخاطرة موجبة حتى 100% وسعرين مختلفين للدخول والوقف.</p>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">أداة حسابية تعليمية؛ لا تشمل الرسوم أو الانزلاق السعري، وليست نصيحة مالية.</p>
    </div>
  );
}

function defaultText(value?: number) {
  return value == null ? "" : String(value);
}

function Out({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`rounded-lg border p-2 ${warn ? "border-warning/50" : ""}`}>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`num font-semibold ${warn ? "text-warning" : ""}`}>{value}</div>
    </div>
  );
}
