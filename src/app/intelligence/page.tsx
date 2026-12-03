import { Suspense } from "react";
import type { Metadata } from "next";
import { IntelligenceWorkspace } from "@/components/intelligence/workspace";

export const metadata: Metadata = { title: "تحليل السوق" };

export default function IntelligencePage() {
  return <Suspense fallback={<p role="status">جارٍ تحميل مركز التحليل…</p>}><IntelligenceWorkspace /></Suspense>;
}
