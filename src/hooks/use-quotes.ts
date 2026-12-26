"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/client/fetcher";
import { loadQuotes } from "@/lib/client/quotes";
import type { ChartData } from "@/lib/analysis/chart-data";
import type { AssetOverview } from "@/types/market";

/** أسعار مجموعة أصول مع مصدر بديل، تتجدد كل دقيقتين */
export function useQuotes<T extends AssetOverview = AssetOverview>(symbols: string[]) {
  const key = [...new Set(symbols)].sort().join(",");
  return useQuery({
    queryKey: ["quotes", key],
    queryFn: () =>
      loadQuotes<T>(
        key.split(","),
        async () => (await apiGet<{ assets: T[] }>(`/api/assets?symbols=${encodeURIComponent(key)}`)).assets,
        (s) => apiGet<ChartData>(`/api/charts/${encodeURIComponent(s)}?timeframe=15m&limit=120`),
      ),
    enabled: key !== "",
    placeholderData: keepPreviousData,
    refetchInterval: 120_000,
  });
}
