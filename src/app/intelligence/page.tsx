import { Suspense } from "react";
import type { Metadata } from "next";
import { IntelligenceWorkspace } from "@/components/intelligence/workspace";
import { STATIC_MODE } from "@/lib/static-mode";

export const metadata: Metadata = { title: "تحليل السوق" };

export default function IntelligencePage() {
  if (STATIC_MODE) {
    return <section className="mx-auto max-w-3xl rounded-3xl border bg-card p-8">
      <h1 className="text-3xl font-semibold">تحليل السوق</h1>
      <p className="mt-3 text-muted-foreground">المحرك المشترك وأرشيف تيليجرام متاحان في نسخة الخادم.</p>
    </section>;
  }
  return <Suspense fallback={<p role="status">جارٍ تحميل مركز التحليل…</p>}><IntelligenceWorkspace /></Suspense>;
}
