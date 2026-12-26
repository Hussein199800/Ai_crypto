import type { Metadata } from "next";
import { PortfolioView } from "@/components/portfolio/portfolio-view";

export const metadata: Metadata = { title: "المحفظة", description: "سجّل صفقاتك وتابع القيمة والربح والخسارة. تبقى البيانات في متصفحك." };

export default function PortfolioPage() {
  return <PortfolioView />;
}
