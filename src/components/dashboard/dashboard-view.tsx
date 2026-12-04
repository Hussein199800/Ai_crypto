"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, BarChart3, Bitcoin, CircleDollarSign, Gauge, Landmark, Sparkles } from "lucide-react";
import { StatCard } from "@/components/common/stat-card";
import { ErrorState } from "@/components/common/states";
import { DataFreshness } from "@/components/common/data-freshness";
import { Skeleton } from "@/components/ui/skeleton";
import { apiGet, errorMessage } from "@/lib/client/fetcher";
import { formatCompact, formatNumber, formatPercent, formatRelative } from "@/lib/formatters";
import { TREND_LABELS } from "@/lib/formatters/labels";
import type { DashboardData } from "@/lib/analysis/dashboard";
import { MarketStatePanel } from "./market-state-panel";
import { MoversList } from "./movers-list";
import { MarketAlerts } from "./market-alerts";
import { reportPath } from "@/lib/routes";

export function DashboardView() {
  const q = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiGet<DashboardData>("/api/market/overview"),
    refetchInterval: 120_000,
  });

  const d = q.data;
  if (q.isError && !d) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const global = d?.global?.meta;
  const dominance = d?.dominance?.meta;
  const updated = global ? formatRelative(global.dataTime ?? global.fetchedAt) : undefined;
  const dominanceUpdated = dominance ? formatRelative(dominance.dataTime ?? dominance.fetchedAt) : undefined;
  const fg = d?.fearGreed;
  const fgTone = fg ? (fg.value >= 75 ? "warning" : fg.value >= 55 ? "positive" : fg.value <= 25 ? "negative" : "neutral") : "neutral";
  const udc = d?.dominance?.usdtDominanceChange24h ?? null;

  return (
    <div className="space-y-8">
      <div className="grid items-start gap-5 xl:grid-cols-[1.2fr_1fr]">
        <MarketStatePanel data={d} loading={q.isLoading} />
        <MarketShares data={d} loading={q.isLoading} />
      </div>
      <section aria-labelledby="stats-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="stats-title" className="text-lg font-semibold">المؤشرات العامة</h2>
          {global ? <DataFreshness meta={d?.meta} /> : !q.isLoading && <p className="text-sm text-muted-foreground">إجمالي السوق غير متاح حاليًا.</p>}
        </div>
        {q.isLoading || !d ? (
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="إجمالي القيمة السوقية"
              concept="macro"
              icon={Landmark}
              value={formatCompact(d.global?.totalMarketCap)}
              change={d.global?.marketCapChange24h ?? null}
              changeLabel="24 ساعة"

              updatedAt={updated}
              href={reportPath("TOTAL")}
            />
            <StatCard
              label="تغير السوق خلال 24 ساعة"
              concept={(d.global?.marketCapChange24h ?? 0) > 0 ? "positive" : (d.global?.marketCapChange24h ?? 0) < 0 ? "negative" : "macro"}
              icon={Activity}
              value={formatPercent(d.global?.marketCapChange24h)}
              hint={TREND_LABELS[d.state.trend]}
              tone={toneOf(d.global?.marketCapChange24h)}
              updatedAt={updated}
              href="/charts?symbol=TOTAL"
            />
            <StatCard
              label="هيمنة البيتكوين BTC.D"
              concept="structure"
              icon={Bitcoin}
              value={d.dominance?.btcDominance != null ? `${formatNumber(d.dominance.btcDominance, 2)}%` : "غير متاح"}
              change={d.dominance?.btcDominanceChange24h ?? null}
              changeUnit="pts"
              tone="neutral"
              updatedAt={dominanceUpdated}
              href={reportPath("BTC.D")}
            />
            <StatCard
              label="هيمنة تيثر USDT.D"
              concept="risk"
              icon={CircleDollarSign}
              value={d.dominance?.usdtDominance != null ? `${formatNumber(d.dominance.usdtDominance, 2)}%` : "غير متاح"}
              change={udc}
              changeUnit="pts"
              hint={udc != null && udc > 0.15 ? "ارتفاع قوي ⚠" : undefined}
              tone={udc != null && udc > 0.15 ? "warning" : "neutral"}
              updatedAt={dominanceUpdated}
              href={reportPath("USDT.D")}
            />
            <StatCard
              label="مؤشر الخوف والطمع"
              concept="prediction"
              icon={Gauge}
              value={fg ? `${fg.value} / 100` : "غير متاح"}
              hint={fg?.classificationAr}
              change={fg && fg.history.length > 1 ? fg.value - fg.history[fg.history.length - 2].value : undefined}
              changeUnit="pts"
              tone={fgTone}
              updatedAt={fg ? formatRelative(fg.timestamp) : undefined}
              href="/about#indicators"
            />
            <StatCard
              label="حجم التداول 24 ساعة"
              concept="liquidity"
              icon={BarChart3}
              value={formatCompact(d.global?.totalVolume24h)}
              hint={d.global?.totalVolume24h != null && d.global.totalMarketCap != null && d.global.totalMarketCap > 0 ? `${((d.global.totalVolume24h / d.global.totalMarketCap) * 100).toFixed(2)}% من القيمة السوقية` : undefined}
              tone="neutral"
              updatedAt={updated}
              href="/charts?symbol=TOTAL"
            />
          </div>
        )}
      </section>

      <MarketAlerts alerts={d?.alerts} hasReadings={d?.hasAlertReadings} loading={q.isLoading} />

      <div className="grid gap-6 lg:grid-cols-2">
        <MoversList title="العملات الأكثر قوة" icon={Sparkles} items={d?.strongest} loading={q.isLoading} tone="positive" />
        <MoversList title="العملات الأكثر ضعفًا" icon={Activity} items={d?.weakest} loading={q.isLoading} tone="negative" />
      </div>

    </div>
  );
}

function toneOf(v: number | null | undefined) {
  if (v == null) return "neutral" as const;
  return v > 0 ? ("positive" as const) : v < 0 ? ("negative" as const) : ("neutral" as const);
}

function MarketShares({ data, loading }: { data?: DashboardData; loading: boolean }) {
  const btc = data?.dominance?.btcDominance;
  const usdt = data?.dominance?.usdtDominance;
  const covered = btc != null && usdt != null && Number.isFinite(btc + usdt) && btc >= 0 && usdt >= 0 && btc + usdt <= 100;
  return <section aria-labelledby="market-shares-title" className="rounded-2xl border bg-card p-5">
    <h2 id="market-shares-title" className="text-lg font-semibold">توزيع القيمة السوقية</h2>
    {covered ? <>
      <div className="my-4 flex flex-wrap items-center justify-around gap-4">
        <div aria-hidden="true" className="grid size-28 shrink-0 place-items-center rounded-full" style={{
          background: `conic-gradient(from -90deg, hsl(var(--c-structure)) 0 ${btc}%, hsl(var(--c-risk)) ${btc}% ${btc + usdt}%, hsl(var(--c-liquidity)) ${btc + usdt}% 100%)`,
        }}><div className="size-20 rounded-full bg-card" /></div>
        <dl className="grid flex-1 gap-2 text-sm">
          {([["بيتكوين", btc, "hsl(var(--c-structure))"], ["تيثر", usdt, "hsl(var(--c-risk))"], ["بقية السوق", 100 - btc - usdt, "hsl(var(--c-liquidity))"]] as const).map(([label, percent, color]) =>
            <div key={label} className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ backgroundColor: color }} />{label}</dt>
              <dd className="num">{formatNumber(percent, 2)}%</dd>
            </div>)}
        </dl>
      </div>
      <DataFreshness meta={data?.dominance?.meta} />
    </> : <p className="py-6 text-sm text-muted-foreground">{loading ? "جارٍ تحميل نسب الهيمنة…" : "نسب الهيمنة اللازمة لرسم التوزيع غير متاحة."}</p>}
  </section>;
}
