"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeft, ChartNoAxesCombined, Coins, Droplets, GitCompareArrows, Loader2, Radio, SlidersHorizontal } from "lucide-react";
import { apiGet, apiSend, ApiClientError, errorMessage } from "@/lib/client/fetcher";
import type { compareReports } from "@/lib/market-intelligence/compare";
import { STATIC_MODE } from "@/lib/static-mode";
import { dateText } from "@/lib/market-intelligence/format";
import { REPORT_KINDS, REPORT_LABELS, type ArchiveItem, type MarketReport, type ReportKind } from "@/lib/market-intelligence/types";
import { ReportDisplay } from "./report";

const actions = { market: Activity, asset: Coins, liquidity: Droplets, opportunities: ChartNoAxesCombined, predictions: Radio };
const shell = "rounded-3xl border border-border/70 bg-card p-5 sm:p-6";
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

function Comparison({ archive }: { archive: ArchiveItem[] }) {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const result = useMutation({
    mutationFn: () => apiGet<ReturnType<typeof compareReports>>(`/api/intelligence/compare?a=${encodeURIComponent(left)}&b=${encodeURIComponent(right)}`),
  });
  return <section className={shell} aria-label="مقارنة التقارير">
    <h2 className="text-lg font-semibold">مقارنة التقارير</h2>
    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      {[[left, setLeft, "التقرير الأول"], [right, setRight, "التقرير الثاني"]].map(([value, set, label]) =>
        <select key={label as string} className={field} aria-label={label as string} value={value as string} onChange={(e) => {
          (set as (v: string) => void)(e.target.value);
          result.reset();
        }}>
          <option value="">{label as string}</option>
          {archive.map((entry) => <option value={entry.id} key={entry.id}>{REPORT_LABELS[entry.kind]} {entry.query ?? ""} · {dateText(entry.createdAt)}{entry.shariaOnly ? " · شرعي" : ""}</option>)}
        </select>
      )}
      <button className={primary} type="button" disabled={!left || !right || left === right || result.isPending} onClick={() => result.mutate()}>قارن</button>
    </div>
    {result.isError && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(result.error)}</p>}
    {result.data && <div className="mt-4 whitespace-pre-wrap break-words rounded-xl bg-muted/50 p-4 text-sm leading-relaxed" dir="auto">{result.data.text}</div>}
  </section>;
}

export function IntelligenceWorkspace() {
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const id = params.get("id");
  const [kind, setKind] = useState<ReportKind>("market");
  const [query, setQuery] = useState("");
  const [shariaOnly, setSharia] = usePreference("cs:intelligence:sharia");
  const [compact, setCompact] = usePreference("cs:intelligence:compact");
  const [compare, setCompare] = useState(false);
  const [extra, setExtra] = useState<{ reports: ArchiveItem[]; next: string | null } | null>(null);
  const [retryId, setRetryId] = useState<string | null>(null);
  const archive = useQuery({
    queryKey: ["intelligence-archive"],
    queryFn: () => apiGet<{ reports: ArchiveItem[]; next: string | null }>("/api/intelligence"),
  });
  const archived = useQuery({
    queryKey: ["intelligence-report", id],
    queryFn: () => apiGet<Archived>(`/api/intelligence/${encodeURIComponent(id!)}`),
    enabled: Boolean(id),
  });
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
      router.replace(`/intelligence?id=${response.info.id}#intelligence-report`, { scroll: false });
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
  const archiveItems = [...new Map([...(archive.data?.reports ?? []), ...(extra?.reports ?? [])].map((entry) => [entry.id, entry])).values()];
  const cursor = extra ? extra.next : archive.data?.next;
  return <div className="mx-auto max-w-6xl space-y-5 pb-8">
    <header className="relative overflow-hidden rounded-[2rem] border border-primary/15 bg-gradient-to-bl from-primary/15 via-background to-background px-6 py-8 sm:px-10 sm:py-10">
      <div className="relative max-w-3xl">
        <Activity className="mb-5 size-9 rounded-xl bg-primary/10 p-2 text-primary" aria-hidden="true" />
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">تحليل السوق</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">حلّل السوق والسيولة والعملات، وراجع تقارير الموقع وتيليجرام من الأرشيف.</p>
      </div>
    </header>

    <section className={shell} aria-label="إنشاء تحليل">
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
          ? "تُحفظ نتائج هذه النسخة في هذا المتصفح. تتوفر هنا القراءات العامة التي يسمح المصدر بجلبها من المتصفح."
          : "يُنشر التقرير في الأرشيف العام. قد يستغرق مسح السوق بضع دقائق."}</p>
        {analysis.isError && <p className="mt-3 text-sm text-destructive" role="alert">
          {errorMessage(analysis.error)} {analysis.error instanceof ApiClientError && analysis.error.status === 401 &&
            <Link className="font-medium underline" href="/login?callbackUrl=%2Fintelligence">تسجيل الدخول</Link>}
        </p>}
      </form>
    </section>

    <div className="flex flex-wrap gap-2">
      <button className={neutral} type="button" aria-expanded={compare} onClick={() => setCompare(!compare)}>
        <GitCompareArrows className="size-4" aria-hidden="true" /> مقارنة التقارير
      </button>
      <button className={neutral} type="button" aria-pressed={compact} onClick={() => setCompact(!compact)}>
        <SlidersHorizontal className="size-4" aria-hidden="true" /> عرض مختصر
      </button>
    </div>

    {compare && <Comparison archive={archiveItems} />}
    {archived.isPending && id && <p role="status">جارٍ تحميل التقرير…</p>}
    {archived.isError && <p className="text-destructive" role="alert">{errorMessage(archived.error)}</p>}
    {archived.data && <ReportDisplay {...archived.data} compact={compact} />}

    <section className={shell} aria-label="أرشيف التقارير">
      <h2 className="text-xl font-semibold">الأرشيف</h2>
      {archive.isPending && <p className="mt-3 text-sm" role="status">جارٍ تحميل الأرشيف…</p>}
      {archive.isError && <p className="mt-3 text-sm text-destructive" role="alert">{errorMessage(archive.error)}</p>}
      {archive.isSuccess && !archiveItems.length && <p className="mt-3 text-sm text-muted-foreground">سيظهر أول تقرير هنا بعد اكتماله.</p>}
      <ul className="mt-2 divide-y">
        {archiveItems.map((entry) => <li key={entry.id}>
          <Link className="flex items-center justify-between gap-4 rounded-lg py-3 hover:text-primary"
            aria-current={id === entry.id ? "true" : undefined} href={`/intelligence?id=${entry.id}#intelligence-report`} scroll={false}>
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
