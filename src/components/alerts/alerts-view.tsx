"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellPlus, BellRing, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ASSETS, getAssetConfig } from "@/config/assets";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/common/states";
import { SectionTitle } from "@/components/common/section-title";
import { ALERT_TYPE_LABELS, DEFAULT_THRESHOLDS, type AlertType } from "@/lib/alerts/evaluate";
import { readAlertStore, createLocalAlert, deleteLocalAlert, ALERTS_KEY } from "@/lib/alerts/local";
import { apiGet, apiSend, errorMessage } from "@/lib/client/fetcher";
import { onLocalChange, parseAmount } from "@/lib/client/local-data";
import { STATIC_MODE } from "@/lib/static-mode";
import { LocalAlertStatus } from "./local-alert-status";
import { formatDateTime } from "@/lib/formatters";

interface AlertRow {
  id: string;
  symbol: string;
  type: AlertType;
  threshold: number | null;
  cooldownMinutes: number;
  isActive: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}
interface EventRow {
  id: string;
  message: string;
  createdAt: string;
}

interface AlertData {
  alerts: AlertRow[];
  events: EventRow[];
  checkedAt?: string | null;
}

/** على الخادم تُحفظ التنبيهات في الحساب، وفي النسخة الثابتة في هذا المتصفح */
const source = STATIC_MODE
  ? {
      load: async (): Promise<AlertData> => readAlertStore(),
      create: async (input: unknown): Promise<unknown> => createLocalAlert(input),
      remove: async (id: string): Promise<unknown> => deleteLocalAlert(id),
    }
  : {
      load: () => apiGet<AlertData>("/api/alerts"),
      create: (input: unknown) => apiSend("/api/alerts", "POST", input),
      remove: (id: string) => apiSend(`/api/alerts/${id}`, "DELETE"),
    };
const failure = (e: unknown) => (STATIC_MODE && e instanceof Error ? e.message : errorMessage(e));

const THRESHOLD_HINT: Partial<Record<AlertType, string>> = {
  PRICE_MOVE: "نسبة التغير خلال 24 ساعة (%)",
  SUPPORT_BREAK: "سعر الدعم (اتركه فارغًا لاستخدام الدعم الآلي)",
  RESISTANCE_BREAK: "سعر المقاومة (اتركه فارغًا لاستخدام المقاومة الآلية)",
  BTC_D_CHANGE: "التغير بالنقاط المئوية خلال 24 ساعة",
  USDT_D_RISE: "الارتفاع بالنقاط المئوية خلال 24 ساعة",
};

export function AlertsView() {
  const qc = useQueryClient();
  const [form, setForm] = useState<{ symbol: string; type: AlertType; threshold: string; cooldownMinutes: string }>({ symbol: "BTC", type: "PRICE_MOVE", threshold: "", cooldownMinutes: "240" });
  const q = useQuery({ queryKey: ["alerts"], queryFn: source.load });
  useEffect(() => (STATIC_MODE ? onLocalChange(ALERTS_KEY, () => void qc.invalidateQueries({ queryKey: ["alerts"] })) : undefined), [qc]);
  const create = useMutation({
    mutationFn: async () => {
      const threshold = form.threshold.trim() ? parseAmount(form.threshold) : undefined;
      if (threshold === null) throw new Error("أدخل العتبة رقمًا موجبًا.");
      return source.create({ symbol: form.symbol, type: form.type, threshold, cooldownMinutes: Number(form.cooldownMinutes) });
    },
    onSuccess: () => {
      toast.success("تم إنشاء التنبيه");
      setForm((f) => ({ ...f, threshold: "" }));
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (e) => toast.error(failure(e)),
  });
  const remove = useMutation({
    mutationFn: source.remove,
    onSuccess: () => {
      toast.success("تم حذف التنبيه");
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (e) => toast.error(failure(e)),
  });
  const needsSymbol = !["BTC_D_CHANGE", "USDT_D_RISE"].includes(form.type);

  return (
    <div className="space-y-6">
      <div className="workspace-heading" data-area="risk">
        <h1 className="font-bold">التنبيهات</h1>
        <p className="text-sm text-muted-foreground">
          {STATIC_MODE ? "تنبيهات بعتبات محافظة وفترة تهدئة لمنع التكرار." : "تنبيهات اختيارية بعتبات محافظة وفترة تهدئة لمنع التكرار. تُقيَّم دوريًا عبر المهمة المجدولة."}
        </p>
      </div>
      {STATIC_MODE && <LocalAlertStatus count={q.data?.alerts.length ?? 0} checkedAt={q.data?.checkedAt ?? null} />}
      <Card className="p-4">
        <SectionTitle concept="risk" title="تنبيه جديد" icon={BellPlus} />
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid content-start gap-1.5">
            <Label htmlFor="type">نوع التنبيه</Label>
            <Select id="type" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as AlertType, symbol: ["BTC_D_CHANGE"].includes(e.target.value) ? "BTC.D" : e.target.value === "USDT_D_RISE" ? "USDT.D" : f.symbol }))}>
              {(Object.keys(ALERT_TYPE_LABELS) as AlertType[]).map((t) => (
                <option key={t} value={t}>
                  {ALERT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="symbol">الأصل</Label>
            <Select id="symbol" value={form.symbol} onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value }))} disabled={!needsSymbol}>
              {ASSETS.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.display}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="threshold">العتبة</Label>
            <Input id="threshold" inputMode="decimal" autoComplete="off" dir="ltr" value={form.threshold} onChange={(e) => setForm((f) => ({ ...f, threshold: e.target.value }))} placeholder={DEFAULT_THRESHOLDS[form.type] != null ? `افتراضي ${DEFAULT_THRESHOLDS[form.type]}` : "اختياري"} />
            {THRESHOLD_HINT[form.type] && <p className="text-xs text-muted-foreground">{THRESHOLD_HINT[form.type]}</p>}
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="cooldown">فترة التهدئة</Label>
            <Select id="cooldown" value={form.cooldownMinutes} onChange={(e) => setForm((f) => ({ ...f, cooldownMinutes: e.target.value }))}>
              <option value="60">ساعة</option>
              <option value="240">4 ساعات</option>
              <option value="720">12 ساعة</option>
              <option value="1440">يوم</option>
            </Select>
          </div>
          <div className="flex items-start lg:pt-5">
            <Button type="submit" className="w-full" disabled={create.isPending}>
              {create.isPending ? <Loader2 className="animate-spin" /> : <BellPlus />}
              إنشاء
            </Button>
          </div>
        </form>
      </Card>

      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState message={failure(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section>
            <SectionTitle concept="risk" title="تنبيهاتي" icon={BellRing} />
            {q.data!.alerts.length === 0 ? (
              <EmptyState title="لا توجد تنبيهات" description="أنشئ تنبيهًا لمتابعة التغيرات المهمة." />
            ) : (
              <Card className="divide-y">
                {q.data!.alerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-3 p-3">
                    <div>
                      <div className="text-sm font-medium">
                        {ALERT_TYPE_LABELS[a.type]} — {getAssetConfig(a.symbol)?.display ?? a.symbol}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        العتبة: <span className="num">{a.threshold ?? DEFAULT_THRESHOLDS[a.type] ?? "آلي"}</span> · التهدئة: <span className="num">{a.cooldownMinutes}</span> دقيقة · آخر إطلاق: {a.lastTriggeredAt ? formatDateTime(a.lastTriggeredAt) : "لم يُطلق بعد"}
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => remove.mutate(a.id)} aria-label="حذف التنبيه">
                      <Trash2 className="text-negative" />
                    </Button>
                  </div>
                ))}
              </Card>
            )}
          </section>
          <section>
            <SectionTitle concept="risk" title="آخر التنبيهات المُطلقة" icon={BellRing} />
            {q.data!.events.length === 0 ? (
              <EmptyState title="لا توجد أحداث بعد" />
            ) : (
              <Card className="divide-y">
                {q.data!.events.map((e) => (
                  <div key={e.id} className="p-3">
                    <p className="text-sm">{e.message}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(e.createdAt)}</p>
                  </div>
                ))}
              </Card>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
