import { Suspense } from "react";
import type { Metadata } from "next";
import { ChartWorkspace } from "@/components/charts/chart-workspace";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "الرسوم البيانية" };

export default function ChartsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[600px]" />}>
      <ChartWorkspace />
    </Suspense>
  );
}
