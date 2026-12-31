"use client";

import { useQueries } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleX, Loader2, RadioTower, RefreshCw } from "lucide-react";
import { SectionTitle } from "@/components/common/section-title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiGet, errorMessage } from "@/lib/client/fetcher";
import { formatDateTime, formatRelative } from "@/lib/formatters";
import { STATIC_MODE } from "@/lib/static-mode";
import type { ChartData } from "@/lib/analysis/chart-data";
import type { DataMeta } from "@/types/market";

const HOUR = 3_600_000;
interface Reading { source: string; time: string; stale: boolean; detail?: string }
const fromMeta = (meta: DataMeta): Reading => ({ source: meta.source, time: meta.dataTime ?? meta.fetchedAt, stale: meta.isStale });

const CHECKS: { key: string; title: string; use: string; maxAge: number; read: () => Promise<Reading> }[] = [
  { key: "global", title: "السوق العام", use: "القيمة السوقية والهيمنة والحجم", maxAge: HOUR, read: async () => fromMeta((await apiGet<{ meta: DataMeta }>("/api/market/global")).meta) },
  {
    key: "candles", title: "الشموع والأسعار", use: "الرسوم والمؤشرات والتقارير", maxAge: 2 * HOUR,
    read: async () => {
      const chart = await apiGet<ChartData>("/api/charts/BTC?timeframe=15m&limit=50");
      return { ...fromMeta(chart.meta), time: new Date(chart.candles.at(-1)!.time).toISOString(), detail: "بداية آخر شمعة" };
    },
  },
  { key: "mood", title: "الخوف والطمع", use: "معنويات السوق", maxAge: 36 * HOUR, read: async () => fromMeta((await apiGet<{ meta: DataMeta }>("/api/market/fear-greed")).meta) },
  ...(STATIC_MODE ? [{
    key: "daily", title: "الاقتصاد الكلي والأخبار", use: "مركز تحليل السوق", maxAge: 36 * HOUR,
    read: async (): Promise<Reading> => {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/readings.json`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("ملف القراءات غير منشور");
      const { generated } = (await res.json()) as { generated: number };
      return { source: "FRED وخلاصات الأخبار", time: new Date(generated).toISOString(), stale: false, detail: "وقت جمع الملف، ويُجمع مرتين يوميًا" };
    },
  }] : []),
];

export function SourceHealth() {
  const results = useQueries({ queries: CHECKS.map((c) => ({ queryKey: ["health", c.key], queryFn: c.read, retry: false, staleTime: 60_000 })) });
  const busy = results.some((r) => r.isFetching);
  return (
    <section>
      <SectionTitle title="حالة المصادر الآن" icon={RadioTower} concept="liquidity" action={
        <Button variant="outline" disabled={busy} onClick={() => results.forEach((r) => void r.refetch())}>{busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}إعادة الفحص</Button>
      } />
      <div className="grid gap-3 sm:grid-cols-2">
        {CHECKS.map((c, i) => {
          const r = results[i];
          const d = r.data;
          const late = d && (d.stale || Date.now() - Date.parse(d.time) > c.maxAge);
          return (
            <Card key={c.key} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="font-semibold">{c.title}</h3><p className="text-xs text-muted-foreground">{c.use}</p></div>
                {r.isFetching ? <Badge variant="neutral"><Loader2 className="size-3 animate-spin" aria-hidden />جارٍ الفحص</Badge>
                  : r.isError ? <Badge variant="risk"><CircleX className="size-3" aria-hidden />لا يستجيب</Badge>
                    : late ? <Badge variant="risk"><CircleAlert className="size-3" aria-hidden />بيانات متأخرة</Badge>
                      : <Badge variant="technical"><CircleCheck className="size-3" aria-hidden />يعمل</Badge>}
              </div>
              {r.isError && !r.isFetching ? <p className="text-sm">{c.key === "daily" ? "تعذر تحميل ملف القراءات اليومية. تظهر أقسامه ناقصة في التحليل." : errorMessage(r.error)}</p>
                : d && <p className="text-sm text-muted-foreground" title={formatDateTime(d.time)}>{d.source} · {formatRelative(d.time)}{d.detail && ` (${d.detail})`}</p>}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
