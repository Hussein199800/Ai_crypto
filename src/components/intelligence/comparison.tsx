"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiGet, errorMessage } from "@/lib/client/fetcher";
import type { compareReports } from "@/lib/market-intelligence/compare";
import { dateText, displayNumber } from "@/lib/market-intelligence/format";
import { REPORT_LABELS, type ArchiveItem } from "@/lib/market-intelligence/types";

const field = "min-h-11 w-full rounded-xl border bg-background px-3 text-sm";

function ArchiveOption({ entry }: { entry: ArchiveItem }) {
  return <option value={entry.id}>
    {REPORT_LABELS[entry.kind]} {entry.query ?? ""} · {dateText(entry.createdAt)}{entry.shariaOnly ? " · شرعي" : ""}
  </option>;
}

export function Comparison({ archive }: { archive: ArchiveItem[] }) {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const first = archive.find((entry) => entry.id === left);
  const choices = first ? archive.filter((entry) => entry.id !== left && entry.kind === first.kind && entry.shariaOnly === first.shariaOnly) : [];
  const second = choices.some((entry) => entry.id === right) ? right : "";
  const result = useMutation({
    mutationFn: () => apiGet<ReturnType<typeof compareReports>>(`/api/intelligence/compare?${new URLSearchParams({ a: left, b: second })}`),
  });
  const comparison = result.data;
  return <div id="report-comparison" className="space-y-4 rounded-2xl bg-muted/40 p-3 sm:p-4">
    <p className="text-sm text-muted-foreground">اختر تقريرين من النوع نفسه وبالفلترة نفسها. لتحليل عملة، اختر تقريرين للعملة نفسها.</p>
    <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={(event) => {
      event.preventDefault();
      if (first && second) result.mutate();
    }}>
      <select className={field} aria-label="التقرير الأول" value={left} onChange={(event) => {
        setLeft(event.target.value);
        setRight("");
        result.reset();
      }}>
        <option value="">التقرير الأول</option>
        {archive.map((entry) => <ArchiveOption key={entry.id} entry={entry} />)}
      </select>
      <select className={field} aria-label="التقرير الثاني" value={second} disabled={choices.length === 0} onChange={(event) => {
        setRight(event.target.value);
        result.reset();
      }}>
        <option value="">{first && !choices.length ? "لا يوجد تقرير مماثل" : "التقرير الثاني"}</option>
        {choices.map((entry) => <ArchiveOption key={entry.id} entry={entry} />)}
      </select>
      <button className="min-h-11 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50" type="submit"
        disabled={!first || !second || result.isPending}>{result.isPending ? "جارٍ المقارنة…" : "قارن"}</button>
    </form>
    {result.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(result.error)}</p>}
    {comparison && <section className="space-y-3" aria-label="نتيجة المقارنة">
      <h3 className="font-semibold">مقارنة تقريرين</h3>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {([[comparison.recent, "الأحدث"], [comparison.previous, "السابق"]] as const).map(([entry, label]) =>
          <div key={entry.id} className="rounded-xl border bg-card p-3">
            <dt className="text-xs text-muted-foreground">{label} · <bdi>{dateText(entry.createdAt)}</bdi></dt>
            <dd className="mt-1">{entry.verdict}</dd>
          </div>
        )}
      </dl>
      {!comparison.metrics.length && <p className="text-sm text-muted-foreground">لا توجد قراءات رقمية حديثة من مصادر متطابقة للمقارنة.</p>}
      <ul className="divide-y">
        {comparison.metrics.map((metric) => <li key={metric.key} className="space-y-1 py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">{metric.label}</span>
            <span className="text-xs text-muted-foreground">الفرق <bdi>{displayNumber(metric.delta)}</bdi> {metric.deltaUnit}</span>
          </div>
          <p>السابق <bdi>{displayNumber(metric.previous)} {metric.unit}</bdi> · الأحدث <bdi>{displayNumber(metric.current)} {metric.unit}</bdi></p>
          <p className="text-xs text-muted-foreground">
            <a className="font-medium text-primary hover:underline" href={metric.currentSource.url} target="_blank" rel="noreferrer"><bdi>{metric.currentSource.provider}</bdi></a>
            {" · الرصد السابق "}<bdi>{dateText(metric.previousSource.observedAt)}</bdi>{" · الأحدث "}<bdi>{dateText(metric.currentSource.observedAt)}</bdi>
          </p>
        </li>)}
        {comparison.assets.map((asset) => <li key={asset.id} className="space-y-1 py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <bdi className="font-medium">{asset.symbol}</bdi>
            <span className="text-xs text-muted-foreground">فرق النقاط <bdi>{displayNumber(asset.delta)}</bdi></span>
          </div>
          <p>السابق <bdi>{asset.previous}/300</bdi> · الأحدث <bdi>{asset.current}/300</bdi></p>
          <p className="text-xs text-muted-foreground">تغطية المعايير · السابق <bdi>{asset.previousCoverage}/30</bdi> · الأحدث <bdi>{asset.currentCoverage}/30</bdi></p>
        </li>)}
      </ul>
      {comparison.added.length > 0 && <p className="text-sm">دخل القائمة · <bdi>{comparison.added.map((asset) => asset.symbol).join("، ")}</bdi></p>}
      {comparison.removed.length > 0 && <p className="text-sm">خرج من القائمة · <bdi>{comparison.removed.map((asset) => asset.symbol).join("، ")}</bdi></p>}
    </section>}
  </div>;
}
