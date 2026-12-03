import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default function HomePage() {
  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">نظرة على السوق</h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">القيمة السوقية والسيولة والهيمنة وحركة الأصول.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/intelligence" prefetch={false}>حلّل السوق <ArrowLeft aria-hidden="true" /></Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/intelligence?kind=opportunities" prefetch={false}>أفضل الفرص</Link>
          </Button>
        </div>
      </header>
      <DashboardView />
    </div>
  );
}
