"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeft, ChartNoAxesCombined, Coins, Droplets, GitCompareArrows, Loader2, Radio } from "lucide-react";
import { apiGet, apiSend, ApiClientError, errorMessage } from "@/lib/client/fetcher";
import { STATIC_MODE } from "@/lib/static-mode";
import { dateText } from "@/lib/market-intelligence/format";
import { REPORT_KINDS, REPORT_LABELS, type ArchiveItem, type MarketReport, type ReportKind } from "@/lib/market-intelligence/types";
import { ReportDisplay } from "./report";
import { Comparison } from "./comparison";

const actions = { market: Activity, asset: Coins, liquidity: Droplets, opportunities: ChartNoAxesCombined, predictions: Radio };
const descriptions: Record<ReportKind, string> = {
  market: "قراءة شاملة للسوق، من الاقتصاد الكلي والسيولة إلى اتجاهات الأصول والمخاطر.",
  asset: "تقييم العملة من 300 نقطة مع مناطق الدخول والإبطال والسيناريوهات عند توفر البيانات.",
  liquidity: "راقب المعروض النقدي والسيولة في الأصول الرقمية وحركة المشتقات.",
  opportunities: "رتّب الفرص بحسب البيانات المتاحة واطّلع على تغطية المعايير لكل أصل.",
  predictions: "اطّلع على تسعير أحداث السوق في Polymarket وKalshi والسيولة حولها.",
};
const shell = "rounded-2xl border border-border/70 bg-card p-4 sm:p-6";
const field = "h-11 min-w-0 rounded-xl border bg-background px-3 text-sm";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium disabled:opacity-50";
const primary = `${button} bg-primary text-primary-foreground hover:bg-primary/90`;
const neutral = `${button} border bg-background hover:bg-muted`;
type Archived = { info: ArchiveItem; report: MarketReport };

function preference(key: string): boolean {
  try { return typeof window !== "undefined" && window.localStorage.getItem(key) === "true"; }
  catch { return false; }
}

function usePreference(key: string) {
  const [value, set] = useState(false);
  useEffect(() => { set(preference(key)); }, [key]);
  const setValue = (v: boolean) => {
    set(v);
    try { window.localStorage.setItem(key, String(v)); } catch { /* Customization remains available in this tab. */ }
  };
  return [value, setValue] as const;
}

export function IntelligenceWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const id = params.get("id");
  const [kind, setKind] = useState<ReportKind>(() => REPORT_KINDS.find((value) => value === params.get("kind")) ?? "market");
  const [query, setQuery] = useState(() => (params.get("symbol") ?? "").slice(0, 100));
  const [shariaOnly, setSharia] = usePreference("cs:intelligence:sharia");
  const [compact, setCompact] = usePreference("cs:intelligence:compact");
  const [compare, setCompare] = useState(false);
  const [extra, setExtra] = useState<{ reports: ArchiveItem[]; next: string | null } | null>(null);
  const [retryId, setRetryId] = useState<string | null>(null);
  const reportElement = useRef<HTMLElement>(null);
  const archive = useQuery({
    queryKey: ["intelligence-archive"],
    queryFn: () => apiGet<{ reports: ArchiveItem[]; next: string | null }>("/api/intelligence"),
  });
  const archived = useQuery({
    queryKey: ["intelligence-report", id],
    queryFn: () => apiGet<Archived>(`/api/intelligence/${encodeURIComponent(id!)}`),
    enabled: Boolean(id),
  });
  const displayedId = archived.data?.info.id;
  useEffect(() => {
    if (!displayedId) return;
    reportElement.current?.focus({ preventScroll: true });
    reportElement.current?.scrollIntoView({ block: "start" });
  }, [displayedId]);
  const append = useMutation({
    mutationFn: (cursor: string) => apiGet<{ reports: ArchiveItem[]; next: string | null }>(`/api/intelligence?cursor=${encodeURIComponent(cursor)}`),
    onSuccess: (newPage) => setExtra((before) => ({ reports: [...(before?.reports ?? []), ...newPage.reports], next: newPage.next })),
  });
  const analysis = useMutation({
    mutationFn: (requestId: string) => apiSend<Archived>("/api/intelligence", "POST", {
      kind, ...(kind === "asset" ? { query: query.trim() } : {}), requestId, shariaOnly: !STATIC_MODE && kind !== "predictions" && shariaOnly,
    }),
    onSuccess: (response) => {
      setRetryId(null);
      client.setQueryData(["intelligence-report", response.info.id], response);
      void client.invalidateQueries({ queryKey: ["intelligence-archive"] });
      router.replace(reportLink(response.info), { scroll: false });
    },
    onError: (error) => {
      if (error instanceof ApiClientError && error.status >= 400 && error.status < 500 && error.status !== 429) setRetryId(null);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    const key = retryId ?? crypto.randomUUID();
    setRetryId(key);
    analysis.mutate(key);
  }
  function changeInputs() {
    analysis.reset();
    setRetryId(null);
  }
  function reportLink(entry: ArchiveItem) {
    const search = new URLSearchParams({ id: entry.id, kind: entry.kind });
    if (entry.query) search.set("symbol", entry.query);
    return `/intelligence?${search}#intelligence-report`;
  }
  const archiveItems = [...new Map([...(archive.data?.reports ?? []), ...(extra?.reports ?? [])].map((entry) => [entry.id, entry])).values()];
  const cursor = extra ? extra.next : archive.data?.next;
  return <div className="mx-auto max-w-6xl space-y-5 pb-8">
    <header className="no-print flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">تحليل السوق</h1>
        <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">ابدأ بتحليل محدد أو استعرض السوق كاملاً.</p>
      </div>
      <a className={neutral} href="#intelligence-archive">الأرشيف والمقارنة</a>
    </header>

    <section className={`${shell} no-print`} aria-label="إنشاء تحليل">
      <form onSubmit={submit}>
        <fieldset disabled={analysis.isPending} className="space-y-4">
          <legend className="mb-3 text-lg font-semibold">تحليل جديد</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {REPORT_KINDS.map((key) => {
              const Icon = actions[key];
              return <button key={key} type="button" aria-pressed={kind === key}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-2 text-sm font-medium transition-colors ${kind === key ? "border-primary/40 bg-primary/10 text-primary" : "bg-background hover:bg-muted"}`}
                onClick={() => { setKind(key); changeInputs(); }}>
                <Icon className="size-4 shrink-0" aria-hidden="true" />{REPORT_LABELS[key]}
              </button>;
            })}
          </div>
          <p className="min-h-10 text-sm text-muted-foreground sm:min-h-0">{descriptions[kind]}</p>
          {kind === "asset" && <label className="block space-y-1.5 text-sm">
            <span>رمز العملة أو معرّف CoinGecko</span>
            <input className={`${field} block w-full sm:max-w-sm`} required dir="ltr" placeholder="BTC أو bitcoin" value={query} maxLength={100}
              onChange={(e) => { setQuery(e.target.value); changeInputs(); }} />
          </label>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <button className={primary} type="submit">
              {analysis.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {analysis.isPending ? "جارٍ تحديث المصادر" : retryId ? "أعد المحاولة" : "ابدأ التحليل"}
            </button>
            {!STATIC_MODE && kind !== "predictions" && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={shariaOnly}
                onChange={(e) => { setSharia(e.target.checked); changeInputs(); }} /> الفلترة الشرعية
            </label>}
          </div>
        </fieldset>
        <p className="mt-3 text-xs text-muted-foreground">{STATIC_MODE
          ? "تُحفظ التقارير في هذا المتصفح. تظهر المصادر التي تحتاج خادمًا في قائمة التغطية."
          : "يُنشر التقرير في الأرشيف العام. قد يستغرق مسح السوق بضع دقائق."}</p>
        {analysis.isPending && <p className="sr-only" role="status">جارٍ جلب المصادر وإنشاء التقرير.</p>}
        {analysis.isError && <p className="mt-3 text-sm text-destructive" role="alert">
          {errorMessage(analysis.error)} {analysis.error instanceof ApiClientError && analysis.error.status === 401 &&
            <Link className="font-medium underline" href="/login?callbackUrl=%2Fintelligence">تسجيل الدخول</Link>}
        </p>}
      </form>
    </section>

    {archived.isPending && id && <p role="status">جارٍ تحميل التقرير…</p>}
    {archived.isError && <p className="text-destructive" role="alert">{errorMessage(archived.error)}</p>}
    {archived.data && <section id="intelligence-report" ref={reportElement} tabIndex={-1}
      aria-labelledby="intelligence-report-title" className="scroll-mt-20 rounded-2xl focus:outline-none">
      <ReportDisplay {...archived.data} compact={compact} onCompactChange={() => setCompact(!compact)} />
    </section>}

    <section id="intelligence-archive" className={`${shell} no-print scroll-mt-20 space-y-3`} aria-label="أرشيف التقارير">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">أرشيف التحليل</h2>
        {archiveItems.length >= 2 && <button className={neutral} type="button" aria-expanded={compare} onClick={() => setCompare(!compare)}>
          <GitCompareArrows className="size-4" aria-hidden="true" /> مقارنة التقارير
        </button>}
      </div>
      {compare && archiveItems.length >= 2 && <Comparison archive={archiveItems} />}
      {archive.isPending && <p className="mt-3 text-sm" role="status">جارٍ تحميل الأرشيف…</p>}
      {archive.isError && <p className="mt-3 text-sm text-destructive" role="alert">{errorMessage(archive.error)}</p>}
      {archive.isSuccess && !archiveItems.length && <p className="mt-3 text-sm text-muted-foreground">سيظهر أول تقرير هنا بعد اكتماله.</p>}
      <ul className="mt-2 divide-y">
        {archiveItems.map((entry) => <li key={entry.id}>
          <Link className="flex items-center justify-between gap-4 rounded-lg px-2 py-3 hover:bg-muted/50 hover:text-primary"
            aria-current={id === entry.id ? "true" : undefined} href={reportLink(entry)} prefetch={false} scroll={false}
            onNavigate={() => {
              if (id !== entry.id) return;
              reportElement.current?.focus({ preventScroll: true });
              reportElement.current?.scrollIntoView({ block: "start" });
            }}>
            <div className="min-w-0">
              <p className="font-medium">{REPORT_LABELS[entry.kind]} {entry.query && <bdi>{entry.query}</bdi>}</p>
              <p className="text-xs text-muted-foreground"><bdi>{dateText(entry.createdAt)}</bdi> · {entry.origin === "telegram" ? "تيليجرام" : entry.origin === "browser" ? "هذا المتصفح" : "الموقع"}{entry.shariaOnly && " · فلترة شرعية"}</p>
            </div>
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
      {cursor && <button className={`${neutral} mt-3`} type="button" disabled={append.isPending} onClick={() => append.mutate(cursor)}>عرض المزيد</button>}
      {append.isError && <p role="alert" className="mt-2 text-sm text-destructive">{errorMessage(append.error)}</p>}
    </section>
  </div>;
}
