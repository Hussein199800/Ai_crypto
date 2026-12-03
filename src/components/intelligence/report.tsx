import { ArrowUpLeft, FileDown } from "lucide-react";
import { dateText, displayNumber, PLAN_METHOD, predictionDetails, SHARIA_LABEL } from "@/lib/market-intelligence/format";
import { REPORT_LABELS, type ArchiveItem, type Evidence, type MarketReport, type Opportunity } from "@/lib/market-intelligence/types";

const panel = "min-w-0 rounded-3xl border border-border/70 bg-card px-5 py-5 sm:px-7";

function Source({ info }: { info: Evidence }) {
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
    <a className="inline-flex items-center gap-1 font-medium text-primary hover:underline" href={info.url} target="_blank" rel="noreferrer">
      <bdi>{info.provider}</bdi><ArrowUpLeft className="size-3" />
    </a>
    <span>الرصد <bdi>{dateText(info.observedAt)}</bdi></span>
    <span>الجلب <bdi>{dateText(info.fetchedAt)}</bdi></span>
    {info.stale && <span className="text-amber-700 dark:text-amber-300">قراءة قديمة</span>}
  </div>;
}

function OpportunityCard({ asset }: { asset: Opportunity }) {
  const plans = [
    ["منطقة الدخول", asset.entry ? `${displayNumber(asset.entry.low)} – ${displayNumber(asset.entry.high)} ${asset.quote}` : "غير متاحة"],
    ["الإبطال", asset.invalidation === null ? "غير متاح" : `${displayNumber(asset.invalidation)} ${asset.quote}`],
    ["الأهداف", asset.targets.length ? `${asset.targets.map(displayNumber).join(" · ")} ${asset.quote}` : "غير متاحة"],
    ["المسافة إلى الإبطال", asset.invalidationDistancePct === null ? "غير متاحة" : `${displayNumber(asset.invalidationDistancePct)}%`],
    ["العائد إلى المخاطرة", displayNumber(asset.rewardRisk)],
    ["المخاطر", asset.risk],
  ];
  return <article className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h3 className="break-words text-xl font-semibold"><bdi>{asset.name} · {asset.symbol}</bdi></h3>
        <p className="mt-1 text-sm text-muted-foreground">{asset.verdict}</p>
      </div>
      <div className="rounded-2xl bg-primary/10 px-4 py-2 text-primary">
        <bdi className="text-xl font-semibold tabular-nums">{asset.score}/300</bdi>
        <p className="text-xs">تغطية <bdi>{asset.assessed}/30</bdi></p>
      </div>
    </div>
    <div className="mt-4 space-y-2 text-sm">
      <p>السعر المرجعي <bdi>{displayNumber(asset.price)} {asset.price === null ? "" : "USD"}</bdi></p>
      <Source info={asset.priceEvidence} />
      <p>{SHARIA_LABEL[asset.sharia.status]}</p>
      {asset.sharia.evidence && <Source info={asset.sharia.evidence} />}
    </div>
    <dl className="my-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {plans.map(([label, value]) => <div className="rounded-xl bg-muted/60 px-3 py-2" key={label}>
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium"><bdi>{value}</bdi></dd>
      </div>)}
    </dl>
    <ul className="mb-3 list-inside list-disc space-y-1 text-sm">{asset.scenarios.map((s) => <li key={s}>{s}</li>)}</ul>
    <p className="mb-2 text-xs text-muted-foreground">{PLAN_METHOD}</p>
    <Source info={asset.levelsEvidence} />
    <details className="mt-4 rounded-xl border px-3 py-2">
      <summary className="cursor-pointer font-medium">تفاصيل المعايير الثلاثين</summary>
      <ul className="mt-2 divide-y">
        {asset.criteria.map((c) => <li key={c.id} className="space-y-1 py-2 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <span>{c.label}</span><span><bdi>{displayNumber(c.value)}</bdi> · <bdi>{c.points === null ? "بلا نقاط" : `${c.points}/10`}</bdi></span>
          </div>
          <p className="text-xs text-muted-foreground">{c.rule}</p>
          <Source info={c.evidence} />
          {c.inputs?.map((info, i) => <Source key={i} info={info} />)}
        </li>)}
      </ul>
    </details>
  </article>;
}

export function ReportDisplay({ report, info, compact }: { report: MarketReport; info: ArchiveItem; compact: boolean }) {
  return <div className="space-y-5" id="intelligence-report">
    <header className={`${panel} bg-gradient-to-bl from-primary/10 via-card to-card`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">{REPORT_LABELS[report.kind]}</h2>
          <p className="mt-1 text-sm text-muted-foreground"><bdi>{dateText(report.createdAt)}</bdi> · {info.origin === "telegram" ? "تيليجرام" : "الموقع"}{report.kind !== "predictions" && ` · الفلترة الشرعية ${report.shariaOnly ? "مفعلة" : "متوقفة"}`}</p>
        </div>
        <a href={`/api/intelligence/${info.id}/pdf`} className="inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm font-medium hover:bg-muted">
          <FileDown aria-hidden="true" className="size-4" /> تنزيل PDF
        </a>
      </div>
      <p className="mt-4 font-medium">{report.verdict}</p>
      {report.coverage && <details className="mt-3 text-sm text-muted-foreground" open={!report.coverage.complete || undefined}>
        <summary className="cursor-pointer">
          {report.coverage.complete ? "مسح مكتمل" : "مسح جزئي"} · {report.coverage.listed} أصل · {report.coverage.pages} صفحة · {report.coverage.eligible} مؤهل · {report.coverage.shortlisted} مرشح · {report.coverage.assessed} بتغطية 22 معياراً أو أكثر
        </summary>
        <p className="my-2">{report.coverage.note}</p>
        <Source info={report.coverage.provider} />
      </details>}
    </header>
    {report.assets.length > 0 && <section className="space-y-3" aria-label="نتائج الأصول">
      {report.assets.map((a) => <OpportunityCard key={a.id} asset={a} />)}
    </section>}
    <section className="grid gap-4 lg:grid-cols-2" aria-label="بيانات السوق">
      {report.sections.map((section) => <article className={panel} key={section.key}>
        <h3 className="text-lg font-semibold">{section.title}</h3>
        <p className="my-2 text-sm text-muted-foreground">{section.assessment}</p>
        <dl className="divide-y">
          {section.metrics.map((m) => <div className={compact ? "py-1.5" : "py-3"} key={m.key}>
            <div className="flex flex-wrap justify-between gap-x-3 text-sm">
              <dt><bdi>{m.label}</bdi></dt>
              <dd className="font-medium"><bdi>{displayNumber(m.value)} {m.value !== null && m.unit}</bdi></dd>
            </div>
            {m.previous !== undefined && <p className="text-xs text-muted-foreground">السابق <bdi>{displayNumber(m.previous)}</bdi></p>}
            {m.prediction && <ul className="my-1 grid grid-cols-1 gap-x-3 text-xs text-muted-foreground sm:grid-cols-2">
              {predictionDetails(m.prediction).map(([label, value]) => <li key={label}>{label} <bdi>{value}</bdi></li>)}
            </ul>}
            <Source info={m.evidence} />
            {m.note && <p className="text-xs text-muted-foreground">{m.note}</p>}
          </div>)}
        </dl>
      </article>)}
    </section>
    {(report.kind === "market" || report.kind === "asset") && <section className={panel}>
      <h3 className="text-lg font-semibold">الأخبار</h3>
      <p className="my-2 text-sm text-muted-foreground">{report.newsStatus}</p>
      <Source info={report.newsEvidence} />
      <ul className="mt-2 divide-y">{report.news.map((item, i) => <li key={i} className="py-2">
        <p className="text-sm"><bdi>{item.title}</bdi></p><Source info={item.evidence} />
      </li>)}</ul>
    </section>}
  </div>;
}
