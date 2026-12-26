"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { ALERTS_KEY, checkLocalAlerts, readAlertStore } from "@/lib/alerts/local";
import { onLocalChange } from "@/lib/client/local-data";
import { getBrowserProvider } from "@/lib/static/provider";

const INTERVAL_MS = 2 * 60_000;

function announce(message: string) {
  toast.warning(message, { duration: 20_000 });
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification("CryptoScope AI", { body: message, lang: "ar", dir: "rtl" });
  } catch {
    /* بعض متصفحات الهاتف تمنع إشعار النظام من الصفحة، ويبقى الإشعار داخل الموقع */
  }
}

/** فحص واحد. القفل يمنع نافذتين مفتوحتين من إطلاق التنبيه نفسه مرتين. */
export async function runAlertCheck(): Promise<boolean> {
  const check = async () => {
    const { fired, checked } = await checkLocalAlerts(await getBrowserProvider());
    fired.forEach((e) => announce(e.message));
    return checked;
  };
  return navigator.locks ? navigator.locks.request("cryptoscope:alerts", check) : check();
}

/** يفحص التنبيهات المحلية ما دام الموقع مفتوحًا في أي صفحة */
export function LocalAlertRunner() {
  useEffect(() => {
    const ids = () => readAlertStore().alerts.map((a) => a.id).join();
    let known = ids();
    const run = () => void (readAlertStore().alerts.length && runAlertCheck().catch(() => undefined));
    run();
    const timer = setInterval(run, INTERVAL_MS);
    const stop = onLocalChange(ALERTS_KEY, () => {
      const now = ids();
      const changed = now !== known;
      known = now;
      if (changed) run();
    });
    return () => {
      clearInterval(timer);
      stop();
    };
  }, []);
  return null;
}
