import { DirectionBadge } from "@/components/common/signal-badges";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY_LABELS } from "@/config/scoring";
import type { IndicatorSignal } from "@/types/analysis";
import { cn } from "@/lib/utils";

export function IndicatorTable({ signals }: { signals: IndicatorSignal[] }) {
  return (
    <>
    <ul className="grid gap-3 md:hidden">{signals.map(s => <li key={s.key} className="rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2"><strong>{s.nameAr}</strong>{s.available && <DirectionBadge value={s.direction} />}</div>
      <p className="mt-1"><bdi className="num">{s.valueText}</bdi> · {s.status}</p>
      <p className="my-2 text-sm">{s.explanation}</p>
      <small className="text-muted-foreground">{CATEGORY_LABELS[s.category]} · {s.available ? `المساهمة ${s.contribution.toFixed(2)}` : "لا يدخل في الحساب"}</small>
    </li>)}</ul>
    <div className="hidden md:block"><Table>
      <TableHeader>
        <TableRow>
          <TableHead>المؤشر</TableHead>
          <TableHead>القيمة الحالية</TableHead>
          <TableHead>الحالة</TableHead>
          <TableHead>الأثر</TableHead>
          <TableHead>المساهمة</TableHead>
          <TableHead className="min-w-[16rem]">الشرح</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {signals.map((s) => (
          <TableRow key={s.key} className={cn(!s.available && "opacity-60")}>
            <TableCell>
              <div className="font-medium">{s.nameAr}</div>
              <div className="text-xs text-muted-foreground" dir="ltr">
                {s.nameEn} · {CATEGORY_LABELS[s.category]}
              </div>
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              <span className="num">{s.valueText}</span>
            </TableCell>
            <TableCell className="text-xs">{s.status}</TableCell>
            <TableCell>{s.available ? <DirectionBadge value={s.direction} /> : <span className="text-xs text-muted-foreground">لا يدخل في الحساب</span>}</TableCell>
            <TableCell className={cn("whitespace-nowrap text-xs font-semibold", s.contribution > 0 ? "text-positive" : s.contribution < 0 ? "text-negative" : "text-muted-foreground")}>
              <span className="num">{s.available ? `${s.contribution > 0 ? "+" : ""}${s.contribution.toFixed(2)}` : "—"}</span>
            </TableCell>
            <TableCell className="text-xs leading-relaxed text-muted-foreground">{s.explanation}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table></div></>
  );
}
