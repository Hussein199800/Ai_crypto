import type { Metadata } from "next";
import { AlertsView } from "@/components/alerts/alerts-view";
import { RequireAuth } from "@/components/common/static-mode";
import { STATIC_MODE } from "@/lib/static-mode";

export const metadata: Metadata = { title: "التنبيهات" };

/** على الخادم صفحة خاصة يحميها الوسيط وتتحقق مسارات الـ API من الجلسة. في النسخة الثابتة تنبيهات محلية في المتصفح. */
export default function AlertsPage() {
  if (STATIC_MODE) return <AlertsView />;
  return (
    <RequireAuth callbackUrl="/alerts">
      <AlertsView />
    </RequireAuth>
  );
}
