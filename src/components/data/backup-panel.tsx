"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DatabaseBackup, Download, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { SectionTitle } from "@/components/common/section-title";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createBackup, DATA_ENTRIES, restoreBackup, summarize, type RestoreResult } from "@/lib/client/backup";
import { formatNumber } from "@/lib/formatters";
import { STATIC_MODE } from "@/lib/static-mode";

const MAX_FILE = 15 * 1024 * 1024;

export function BackupPanel() {
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ReturnType<typeof summarize>>([]);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [result, setResult] = useState<RestoreResult | null>(null);
  const refresh = () => {
    try {
      setRows(summarize(window.localStorage));
    } catch {
      setRows([]);
    }
  };
  useEffect(() => {
    refresh();
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => undefined);
  }, []);
  const total = rows.reduce((s, r) => s + r.count, 0);

  const download = () => {
    const url = URL.createObjectURL(new Blob([createBackup(window.localStorage)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `cryptoscope-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const restore = async (picked: File | undefined) => {
    if (!picked) return;
    setResult(null);
    try {
      if (picked.size > MAX_FILE) throw new Error("الملف أكبر من 15 ميغابايت.");
      const done = restoreBackup(window.localStorage, await picked.text());
      setResult(done);
      for (const e of DATA_ENTRIES) window.dispatchEvent(new Event(e.key));
      window.dispatchEvent(new Event("cryptoscope:watchlist"));
      void qc.invalidateQueries();
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذرت قراءة الملف.");
    } finally {
      if (file.current) file.current.value = "";
    }
  };

  const protect = async () => {
    const ok = await navigator.storage.persist().catch(() => false);
    setPersisted(ok);
    if (ok) toast.success("لن يحذف المتصفح بياناتك تلقائيًا عند امتلاء الجهاز");
    else toast.info("لم يسمح المتصفح بالحماية الآن. النسخة الاحتياطية هي الأضمن.");
  };

  return (
    <section>
      <SectionTitle title="بياناتك في هذا المتصفح" subtitle={STATIC_MODE ? "لا حساب ولا خادم: مسح بيانات المتصفح يحذفها، ولا تنتقل إلى جهاز آخر إلا بنسخة منك." : "البيانات المحفوظة محليًا فقط. ما في حسابك محفوظ على الخادم."} icon={DatabaseBackup} concept="liquidity" />
      <Card className="space-y-5 p-4 sm:p-5">
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.key} className="flex justify-between gap-3 border-b py-2 text-sm"><span>{r.label}</span><span className="num font-medium">{formatNumber(r.count, 0)}</span></li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <Button onClick={download} disabled={total === 0}><Download />تنزيل نسخة احتياطية</Button>
          <Button variant="outline" onClick={() => file.current?.click()}><Upload />استعادة من ملف</Button>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="ملف النسخة الاحتياطية" onChange={(e) => void restore(e.target.files?.[0])} />
          {persisted === false && <Button variant="outline" onClick={protect}><ShieldCheck />منع الحذف التلقائي</Button>}
        </div>
        {result && (
          <div role="status" className="rounded-xl border bg-muted/50 p-4 text-sm leading-relaxed">
            {result.added.length ? <p>أُضيف: {result.added.map((a) => `${a.label} (${a.count})`).join("، ")}.</p> : !result.failed.length && <p>كل ما في الملف موجود لديك بالفعل.</p>}
            {result.failed.length > 0 && <p className="text-risk">تعذرت استعادة: {result.failed.join("، ")}. بقيت بياناتك الحالية كما هي.</p>}
          </div>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">تضيف الاستعادة ما ينقصك ولا تحذف شيئًا موجودًا. الملف غير مشفّر ويحتوي صفقاتك، فاحفظه في مكان خاص.</p>
      </Card>
    </section>
  );
}
