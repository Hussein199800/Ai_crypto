"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FileSearch, History } from "lucide-react";
import { getAssetConfig } from "@/config/assets";
import { ChangeBadge } from "@/components/common/change-badge";
import { SectionTitle } from "@/components/common/section-title";
import { RecommendationBadge } from "@/components/common/signal-badges";
import { EmptyState, ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuotes } from "@/hooks/use-quotes";
import { apiGet, errorMessage } from "@/lib/client/fetcher";
import { formatPrice, formatRelative } from "@/lib/formatters";
import { reportPath } from "@/lib/routes";
import type { ReportRecord } from "@/types/analysis";

/** التقارير المحفوظة وحركة السعر منذ إنشائها */
export function SavedOutcomes() {
  const reports = useQuery({
    queryKey: ["reports", "outcomes"],
    queryFn: () => apiGet<{ items: ReportRecord[] }>("/api/reports?pageSize=50"),
  });
  const items = (reports.data?.items ?? []).filter((r) => r.id && !r.isMock && r.priceAtAnalysis && getAssetConfig(r.symbol)?.kind === "CRYPTO");
  const prices = useQuotes(items.map((r) => r.symbol));

  return (
    <section>
      <SectionTitle title="تقاريرك المحفوظة وما حدث بعدها" subtitle="تغير السعر من لحظة إنشاء التقرير إلى الآن." icon={History} concept="structure" />
      {reports.isLoading ? <Skeleton className="h-40" /> : reports.isError ? (
        <ErrorState message={errorMessage(reports.error)} onRetry={() => reports.refetch()} />
      ) : !items.length ? (
        <EmptyState icon={FileSearch} title="لا توجد تقارير محفوظة بعد" description="أنشئ تقريرًا لأي عملة، ثم عد إلى هنا لترى ما حدث للسعر بعده." action={<Button asChild><Link href="/reports?new=1" prefetch={false}>إنشاء تقرير</Link></Button>} />
      ) : (
        <Card className="divide-y">
          {items.map((r) => {
            const price = prices.data?.quotes.get(r.symbol)?.price;
            const move = price != null ? (price / r.priceAtAnalysis! - 1) * 100 : null;
            return (
              <Link key={r.id} href={reportPath(r.symbol, r.id)} prefetch={false} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/40">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-medium">{r.symbol}<RecommendationBadge value={r.recommendation} /></div>
                  <p className="text-xs text-muted-foreground">{formatRelative(r.createdAt)} · الدرجة <span className="num">{r.score}</span></p>
                </div>
                <div className="space-y-1 text-end">
                  {prices.isLoading ? <Skeleton className="h-5 w-20" /> : <ChangeBadge value={move} label="منذ التقرير" className="text-sm" />}
                  <p className="text-xs text-muted-foreground">كان <span className="num">{formatPrice(r.priceAtAnalysis)}</span></p>
                </div>
              </Link>
            );
          })}
        </Card>
      )}
    </section>
  );
}
