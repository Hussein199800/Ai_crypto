import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MarketCover } from "@/components/layout/market-cover";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export default function HomePage() {
  return (
    <div className="space-y-7">
      <MarketCover title="نبض السوق" description="تابع حركة السيولة والهيمنة، وافتح تقريرك من أحدث القراءات المتاحة.">
        <Link href="/intelligence" prefetch={false}>حلّل السوق <ArrowLeft size={17} aria-hidden /></Link>
        <Link href="/intelligence?kind=opportunities" prefetch={false}>أفضل الفرص</Link>
      </MarketCover>
      <DashboardView />
    </div>
  );
}
