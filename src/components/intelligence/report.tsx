import { metricReading, sectionReading } from "./reading";
import { ArrowUpLeft, FileDown } from "lucide-react";
import { dateText, displayNumber, FEED_LABEL, PLAN_METHOD, predictionDetails, SHARIA_LABEL } from "@/lib/market-intelligence/format";
import { REPORT_LABELS, type ArchiveItem, type Evidence, type FeedStatus, type MarketReport, type Opportunity, type Metric, type Section } from "@/lib/market-intelligence/types";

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

function FeedList({ feeds }: { feeds: FeedStatus[] }) {
  if (!feeds.length) return null;
  return <details className="mt-3 text-sm text-muted-foreground">
    <summary className="cursor-pointer">حالة المصادر</summary>
    <ul className="mt-2 space-y-2">{feeds.map((feed) => <li key={feed.evidence.url}>
      <Source info={feed.evidence} /> <span className="text-xs">{FEED_LABEL[feed.state]}</span>
    </li>)}</ul>
  </details>;
}

async function printReport(report: MarketReport) {
  const page = window.open("", "_blank");
  if (!page) return window.print();
  page.opener = null;
  const { reportPdfDocument } = await import("@/lib/market-intelligence/pdf-document");
  page.document.open();
  page.document.write(reportPdfDocument(report));
  page.document.close();
  await page.document.fonts.ready;
  page.focus();
  page.print();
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
      {plans.map(([label, value]) => <div className="rounded-xl bg-muted/60 px-3 py-2" data-plan={label} key={label}>
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium"><bdi>{value}</bdi></dd>
      </div>)}
    </dl>
    {asset.rewardRisk !== null && asset.rewardRisk < 1 && <p className="reading-risk"><strong>انتبه للعائد</strong> · المسافة إلى الهدف الأول أصغر من المسافة إلى الإبطال عند الحد الأعلى للدخول.</p>}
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

function MetricRow({ m, compact }: { m: Metric; compact: boolean }) {
  const interpretation = metricReading(m);
  return <div className={compact ? "py-1.5" : "py-3"}>
    <div className="flex flex-wrap justify-between gap-x-3 text-sm">
      <dt><bdi>{m.label}</bdi></dt>
      <dd className="font-medium"><bdi>{displayNumber(m.value)} {m.value !== null && m.unit}</bdi></dd>
    </div>
    {m.previous !== undefined && <p className="text-xs text-muted-foreground">السابق <bdi>{displayNumber(m.previous)}</bdi></p>}
    {m.prediction && <ul className="my-1 grid grid-cols-1 gap-x-3 text-xs text-muted-foreground sm:grid-cols-2">
      {predictionDetails(m.prediction).map(([label, value]) => <li key={label}>{label} <bdi>{value}</bdi></li>)}
    </ul>}
    {interpretation && <p className="my-1 text-sm">{interpretation}</p>}
    <details className="reading-source"><summary>المصدر والتوقيت</summary><Source info={m.evidence} />
    {m.inputs?.map((source) => <Source key={source.url} info={source} />)}
    </details>
    {m.note && <p className="text-xs text-muted-foreground">{m.note}</p>}
  </div>;
}

function ReadingCard({ section, compact }: { section: Section; compact: boolean }) {
  const reading = sectionReading(section);
  const available = section.metrics.filter(m => m.value !== null && !m.evidence.stale);
  const missing = section.metrics.filter(m => m.value === null || m.evidence.stale);
  return <article id={`reading-${section.key}`} className={`${panel} reading-card scroll-mt-20`} data-tone={reading.tone} data-section={section.key}>
    <h3 className="text-xl font-semibold">{section.title}</h3>
    <div className="reading-message"><strong>{reading.label}</strong><p>{reading.message}</p></div>
    {!available.length && missing.some(m => m.note?.includes("COINGLASS_API_KEY")) && <p className="mb-3 text-sm">يتطلب هذا القسم تفعيل مصدر CoinGlass للموقع.</p>}
    {available.length > 0 && <p className="mb-3 leading-relaxed">{section.assessment}</p>}
    <dl className="divide-y">{available.map(m => <MetricRow key={m.key} m={m} compact={compact} />)}</dl>
    {missing.length > 0 && <details className="reading-missing"><summary>قراءات قديمة أو غير متاحة ({missing.length})</summary>
      <p className="my-2 text-sm">{[...new Set(missing.map(m => m.note).filter(Boolean))].join(" · ")}</p>
      <dl className="divide-y">{missing.map(m => <MetricRow key={m.key} m={m} compact />)}</dl>
    </details>}
  </article>;
}

export function ReportDisplay({ report, info, compact, onCompactChange }: {
  report: MarketReport; info: ArchiveItem; compact: boolean; onCompactChange: () => void;
}) {
  const market = report.kind === "market";
  const assets = report.assets.length > 0 && <section className="space-y-3" aria-label="نتائج الأصول">
    {report.assets.map((a) => <OpportunityCard key={a.id} asset={a} />)}
  </section>;
  return <div className="space-y-5">
    <header className={`${panel} bg-gradient-to-bl from-primary/10 via-card to-card`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="intelligence-report-title" className="text-2xl font-semibold">{REPORT_LABELS[report.kind]}</h2>
          <p className="mt-1 text-sm text-muted-foreground"><bdi>{dateText(report.createdAt)}</bdi> · {info.origin === "telegram" ? "تيليجرام" : info.origin === "browser" ? "هذا المتصفح" : "الموقع"}{report.kind !== "predictions" && ` · الفلترة الشرعية ${report.shariaOnly ? "مفعلة" : "متوقفة"}`}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {report.scope === "browser" ? <button type="button" onClick={() => void printReport(report)} className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium hover:bg-muted"><FileDown aria-hidden="true" className="size-4" /> طباعة / حفظ PDF</button> : <a href={`/api/intelligence/${info.id}/pdf`} className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium hover:bg-muted">
            <FileDown aria-hidden="true" className="size-4" /> تنزيل PDF
          </a>}
          <button type="button" aria-pressed={compact} onClick={onCompactChange}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${compact ? "border-primary/40 bg-primary/10 text-primary" : "hover:bg-muted"}`}>عرض مختصر</button>
        </div>
      </div>
      <div className="report-decision">
        <h3 className="text-sm font-semibold text-muted-foreground">الحكم النهائي</h3>
        <p className="mt-1 text-xl font-semibold leading-relaxed">{report.verdict}</p>
        {report.brief && <p className="mt-3"><strong>الخطوة التالية</strong> {report.brief.nextStep}</p>}
      </div>
      {report.brief && <div className="mt-2 space-y-2 text-sm text-muted-foreground">
        <p>منظور السبوت · الثقة بالقراءات {report.brief.quality} · {report.brief.basis}</p>
        {report.brief.risks.length > 0 && <ul aria-label="المخاطر" className="list-inside list-disc">
          {report.brief.risks.map((risk) => <li key={risk}>{risk}</li>)}
        </ul>}
      </div>}
      {report.coverage && <details className="mt-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer">
          {report.coverage.complete ? "مسح مكتمل" : "مسح جزئي"} · {report.coverage.listed} أصل · {report.coverage.pages} صفحة · {report.coverage.eligible} مؤهل · {report.coverage.shortlisted} مرشح · {report.coverage.assessed} بتغطية 22 معياراً أو أكثر
        </summary>
        <p className="my-2">{report.coverage.note}</p>
        <Source info={report.coverage.provider} />
      </details>}
    </header>
    {report.sections.length > 1 && <nav aria-label="فهرس المؤشرات" className="no-print rounded-2xl border bg-card p-4">
      <h3 className="mb-2 font-semibold">انتقل إلى مؤشرات التقرير</h3>
      <div className="flex flex-wrap gap-2">{report.sections.map((section) =>
        <a key={section.key} href={`#reading-${section.key}`} data-section={section.key} className="reading-index rounded-lg bg-muted px-3 py-2 text-sm hover:text-primary">{section.title}</a>)}</div>
    </nav>}
    {!market && assets}
    <section className="grid gap-4 lg:grid-cols-2" aria-label="بيانات السوق">
      {report.sections.map(section => <ReadingCard key={section.key} section={section} compact={compact} />)}
    </section>
    {(report.kind === "market" || report.kind === "asset") && <section className={panel}>
      <h3 className="text-lg font-semibold">الأخبار</h3>
      <p className="my-2 text-sm text-muted-foreground">{report.newsStatus}</p>
      <Source info={report.newsEvidence} />
      <ul className="mt-2 divide-y">{report.news.map((item, i) => <li key={i} className="py-2">
        <p className="text-sm"><bdi>{item.title}</bdi></p><Source info={item.evidence} />
      </li>)}</ul>
      <FeedList feeds={report.newsSources ?? []} />
    </section>}
    {market && assets}
    {report.commentary && <section className={panel}>
      <h3 className="text-lg font-semibold">منشورات وتصريحات عامة</h3>
      <ul className="mt-2 divide-y">{report.commentary.items.map((item) => <li key={item.evidence.url} className="py-2">
        <p className="text-sm"><bdi>{item.title}</bdi></p><Source info={item.evidence} />
      </li>)}</ul>
      <FeedList feeds={report.commentary.sources} />
    </section>}
    {report.synthesis && <section className={panel}>
      <h3 className="text-lg font-semibold">فرضيات مساعدة</h3>
      <p className="text-xs text-muted-foreground"><bdi>{report.synthesis.model}</bdi></p>
      {report.synthesis.hypotheses.length ? <ul className="mt-2 space-y-3">{report.synthesis.hypotheses.map((h) => <li key={h.interpretation}>
        <p className="text-sm">{h.interpretation}</p><p className="text-sm text-muted-foreground">اختبار الفرضية · {h.check}</p>
        {h.sources.map((source, i) => <Source key={i} info={source} />)}
      </li>)}</ul> : <p className="mt-2 text-sm">{report.synthesis.state === "unavailable" ? "تعذّر تشغيل النموذج." : "لم يُرجع النموذج فرضية مستندة إلى الأدلة."}</p>}
    </section>}

  </div>;
}
