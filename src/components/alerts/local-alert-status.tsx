"use client";

import { useEffect, useState } from "react";
import { BellRing, Info, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/formatters";
import { runAlertCheck } from "./local-alert-runner";

export function LocalAlertStatus({ count, checkedAt }: { count: number; checkedAt: string | null }) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
  }, []);

  const check = async () => {
    setBusy(true);
    try {
      if (await runAlertCheck()) toast.success("اكتمل فحص التنبيهات");
      else toast.error("تعذر الحصول على قراءات حديثة. لم يتغير أي تنبيه.");
    } catch {
      toast.error("تعذر فحص التنبيهات. حاول بعد دقيقة.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="grid gap-3 border-risk/30 p-4">
      <p className="flex gap-2 text-sm leading-relaxed">
        <Info className="mt-1 size-4 shrink-0 text-risk" aria-hidden />
        <span>
          <strong>تعمل التنبيهات ما دام الموقع مفتوحًا.</strong> يفحصها المتصفح كل دقيقتين تقريبًا في أي صفحة من الموقع، ويتوقف الفحص عند إغلاقه أو نوم الجهاز. لا تعتمد عليها بديلًا عن أمر وقف خسارة لدى منصتك.
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={check} disabled={busy || count === 0}>
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          افحص الآن
        </Button>
        {permission === "default" && (
          <Button variant="outline" onClick={async () => setPermission(await Notification.requestPermission())}>
            <BellRing />
            تفعيل إشعارات الجهاز
          </Button>
        )}
        <span className="text-sm text-muted-foreground">
          {checkedAt ? `آخر فحص مكتمل: ${formatDateTime(checkedAt)}` : "لم يكتمل أي فحص بعد"}
          {permission === "granted" && " · إشعارات الجهاز مفعّلة"}
          {permission === "denied" && " · إشعارات الجهاز محظورة من إعدادات المتصفح، وتظهر التنبيهات داخل الموقع"}
        </span>
      </div>
    </Card>
  );
}
