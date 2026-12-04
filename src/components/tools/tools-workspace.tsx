"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownCircle, ArrowUpCircle, MinusCircle, RefreshCw, Search } from "lucide-react";
import { ASSETS, getAssetConfig } from "@/config/assets";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { DataFreshness } from "@/components/common/data-freshness";
import { ErrorState } from "@/components/common/states";
import { apiGet, errorMessage } from "@/lib/client/fetcher";
import { formatAssetValue } from "@/lib/formatters";
import { TIMEFRAME_LABELS } from "@/lib/timeframes";
import { TOOL_CATALOG } from "@/lib/tools/registry";
import type { ToolsResponse } from "@/lib/tools/run";
import { TOOL_CATEGORY_LABELS, type ToolCategory } from "@/lib/tools/types";
import { TIMEFRAMES, type Timeframe } from "@/types/market";
import { cn } from "@/lib/utils";
import { DailyCloseCountdown, FearGreedCard } from "./market-clock";
import { RiskCalculator } from "./risk-calculator";
import { ToolCard } from "./tool-card";

const FAV_KEY = "cryptoscope:tool-favorites:v1";
type Filter = "all" | "favorites" | ToolCategory;
const filters = ["all", "favorites", ...Object.keys(TOOL_CATEGORY_LABELS)] as Filter[];

function readFavs(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(FAV_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function ToolsWorkspace() {
  const params = useSearchParams();
  const [symbol, setSymbol] = useState(getAssetConfig(params.get("symbol") ?? "BTC")?.symbol ?? "BTC");
  const [timeframe, setTimeframe] = useState<Timeframe>("4h");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [favs, setFavs] = useState<string[]>([]);
  const [showClock, setShowClock] = useState(false);
  useEffect(() => setFavs(readFavs()), []);

  const toggleFav = (id: string) => {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    setFavs(next);
    try {
      window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      /* التخزين غير متاح */
    }
  };

  const q = useQuery({
    queryKey: ["tools", symbol, timeframe],
    queryFn: () => apiGet<ToolsResponse>(`/api/tools/${encodeURIComponent(symbol)}?timeframe=${timeframe}`),
    staleTime: 60_000,
  });
  const cfg = getAssetConfig(symbol);
  const kind = cfg?.kind ?? "CRYPTO";
  const byId = useMemo(() => new Map((q.data?.results ?? []).map((r) => [r.id, r])), [q.data]);

  const visible = TOOL_CATALOG.filter((t) => {
    if (filter === "favorites" && !favs.includes(t.id)) return false;
    if (filter !== "all" && filter !== "favorites" && t.category !== filter) return false;
    const s = search.trim().toLowerCase();
    return !s || t.nameAr.includes(search.trim()) || t.nameEn.toLowerCase().includes(s) || t.descriptionAr.toLowerCase().includes(s);
  });

  const scored = (q.data?.results ?? []).filter((r) => r.status === "ok" && r.score !== null);
  const bull = scored.filter((r) => r.verdict === "bullish").length;
  const bear = scored.filter((r) => r.verdict === "bearish").length;
  const neutral = scored.length - bull - bear;
  const unified = byId.get("tools6");
  const riskPlan = byId.get("risk-plan");
  const stop = riskPlan?.levels?.find((l) => l.label === "وقف الخسارة")?.price;
  const target = riskPlan?.levels?.find((l) => l.label.startsWith("هدف"))?.price;
  const filterLabel = (f: Filter) => f === "all" ? "كل الأدوات" : f === "favorites" ? `المفضلة (${favs.length})` : TOOL_CATEGORY_LABELS[f];

  return (
    <div className="space-y-5">
      <div className="workspace-heading" data-area="tools">
        <h1 className="text-2xl font-bold">أدوات التحليل</h1>
        <p className="text-sm text-muted-foreground">اختر الأصل والإطار الزمني، ثم تصفّح الأدوات الفنية والإحصائية.</p>
      </div>

      <Card className="grid gap-3 p-3 lg:grid-cols-[auto_auto_1fr]">
        <Select aria-label="الأصل" value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full lg:w-52">
          {ASSETS.map((a) => (
            <option key={a.symbol} value={a.symbol}>
              {a.display} — {a.nameAr}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap rounded-md border p-0.5" role="group" aria-label="الإطار الزمني">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              aria-pressed={timeframe === tf}
              className={cn("min-h-10 whitespace-nowrap rounded px-2.5 text-xs", timeframe === tf ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent")}
            >
              {TIMEFRAME_LABELS[tf]}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن أداة (مثال: SMC، إيشيموكو، Monte)" className="ps-9" aria-label="بحث في الأدوات" />
        </div>
      </Card>

      <label className="grid gap-1.5 text-sm md:hidden">
        تصنيف الأدوات
        <Select aria-label="تصنيف الأدوات" className="min-h-11" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
          {filters.map((f) => <option key={f} value={f}>{filterLabel(f)}</option>)}
        </Select>
      </label>
      <div className="hidden flex-wrap gap-2 md:flex" role="group" aria-label="تصنيف الأدوات">
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn("whitespace-nowrap rounded-full border px-3 py-1.5 text-xs", filter === f ? "border-primary bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent")}
          >
            {filterLabel(f)}
          </button>
        ))}
      </div>

      {q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold">{cfg?.display}</span>
              <span className="num text-lg">{q.isLoading ? "…" : formatAssetValue(q.data?.price ?? null, kind)}</span>
              <span className="text-xs text-muted-foreground">· {TIMEFRAME_LABELS[timeframe]}</span>
            </div>
            {q.data && <DataFreshness meta={{ source: q.data.sources.join("، ") || "—", fetchedAt: q.data.generatedAt, isStale: q.data.isStale, isMock: q.data.isMock }} />}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {unified?.status === "ok" && <span className="rounded-full border px-3 py-1">التصويت الموحد: {unified.headline}</span>}
            <span className="inline-flex items-center gap-1 text-positive"><ArrowUpCircle className="h-4 w-4" aria-hidden /> {bull}</span>
            <span className="inline-flex items-center gap-1 text-warning"><MinusCircle className="h-4 w-4" aria-hidden /> {neutral}</span>
            <span className="inline-flex items-center gap-1 text-negative"><ArrowDownCircle className="h-4 w-4" aria-hidden /> {bear}</span>
            <Button variant="outline" size="sm" onClick={() => q.refetch()} disabled={q.isFetching}>
              <RefreshCw className={q.isFetching ? "animate-spin" : ""} />
              تحديث
            </Button>
          </div>
        </Card>
      )}

      <details className="rounded-xl border bg-card p-3" onToggle={(event) => setShowClock(event.currentTarget.open)}>
        <summary className="cursor-pointer text-sm font-medium">موعد إغلاق الشمعة اليومية ومؤشر الخوف والطمع</summary>
        {showClock && <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <DailyCloseCountdown />
          <FearGreedCard />
        </div>}
      </details>

      {(filter === "all" || filter === "risk") && <details className="rounded-xl border bg-card p-3" open={filter === "risk" || undefined}>
        <summary className="cursor-pointer text-sm font-medium">حاسبة حجم المركز</summary>
        <RiskCalculator key={symbol} defaults={{ entry: q.data?.price ?? undefined, stop, target }} />
      </details>}

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{filter === "favorites" ? "لم تضف أي أداة إلى المفضلة بعد — اضغط النجمة على أي أداة." : "لا توجد أدوات مطابقة للبحث."}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => (
            <ToolCard key={t.id} tool={t} result={byId.get(t.id)} loading={q.isLoading} kind={kind} favorite={favs.includes(t.id)} onToggleFavorite={() => toggleFav(t.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
