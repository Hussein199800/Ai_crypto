import { dateText, displayNumber, FEED_LABEL, PLAN_METHOD, predictionDetails, SHARIA_LABEL, sourceIndex } from "./format";
import { REPORT_LABELS, type Evidence, type FeedStatus, type MarketReport, type Opportunity } from "./types";

const escape = (text: string | number) => String(text).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const bidi = (value: string | number) => `<bdi>${escape(value)}</bdi>`;
const amount = (value: number | null, unit = "") => bidi(value === null ? "غير متاح" : [displayNumber(value), unit].filter(Boolean).join(" "));

type Cite = (src: Evidence) => string;

export function pdfStyle(fonts: string) {
  return `${fonts}
    @page{size:A4;margin:13mm 12mm 15mm}
    :root{color:#172235;--accent:#125853;--secondary:#506070;--line:#dce7e6;--surface:#eef6f5}
    *{box-sizing:border-box}
    body{margin:0;font:11.5pt/1.5 PlexArabic,PlexLatin,Arial,sans-serif;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    main{width:100%}
    a{color:var(--accent);text-decoration:none}
    p{margin:0 0 7pt;widows:2;orphans:2}
    h1,h2,h3{line-height:1.25;color:#132840;margin:0 0 8pt;break-after:avoid}
    h1{font-size:27pt}
    h2{font-size:17pt;border-bottom:1pt solid var(--line);padding-bottom:5pt}
    h3{font-size:13pt}
    section{margin:0 0 17pt}
    .masthead{padding:10pt 0 8pt;border-top:4pt solid var(--accent)}
    .brand{color:var(--accent);font-weight:600;letter-spacing:.03em;margin:0 0 4pt}
    .meta,.note,small{font-size:9.5pt;color:var(--secondary)}
    .meta span+span::before{content:" · ";padding-inline:3pt}
    .sample{display:inline-block;padding:2pt 7pt;border:1pt solid #8e5717;color:#76480f;border-radius:4pt;font-size:10pt;margin-bottom:6pt}
    .summary{background:var(--surface);border-inline-start:3pt solid var(--accent);padding:11pt 12pt;break-inside:avoid}
    .summary h2{border:0;padding:0;margin-bottom:5pt}
    .summary p:last-child{margin:0}
    nav{margin:0 0 15pt;break-inside:avoid;font-size:10.5pt}
    nav a{display:inline-block;padding:2pt 7pt;margin:0 0 4pt 4pt;border:1px solid var(--line);border-radius:8pt}
    table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 8pt;font-size:11pt}
    caption{text-align:start;color:var(--secondary);font-size:9.5pt}
    thead{display:table-header-group}
    th,td{padding:5pt 6pt;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
    th{background:var(--surface);color:#233b4a;font-weight:600}
    tr{break-inside:avoid}
    tbody tr:nth-child(even){background:#f7fafb}
    .numeric{font-variant-numeric:tabular-nums}
    .ref{display:inline-block;direction:ltr;unicode-bidi:isolate;font-weight:600;font-size:9pt;white-space:nowrap;margin-inline:2pt}
    .muted{color:var(--secondary)}
    .stale{color:#76480f}
    .metric-note{display:block;margin-top:1pt}
    dt{font-size:10pt;font-weight:600;color:var(--secondary)}
    dd{margin:0;font-weight:600}
    .levels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5pt;margin:0 0 8pt}
    .levels div{padding:5pt 7pt;border:1px solid var(--line);border-radius:5pt;break-inside:avoid}
    .coverage{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5pt;padding:0;margin:0 0 7pt}
    .coverage div{padding:5pt;background:var(--surface)}
    .unavailable{color:var(--secondary)}
    .asset{margin-top:13pt}
    ul{margin:0 0 7pt;padding-inline-start:17pt}
    li{margin-bottom:3pt;break-inside:avoid}
    .rule{display:block;color:var(--secondary);font-size:9.5pt}
    a, tr, dt, dd {overflow-wrap:anywhere}
  `;
}

function summaryTable(assets: Opportunity[]) {
  if (!assets.length) return "";
  return `<table aria-label="ملخص الأصول"><colgroup><col style="width:28%"><col style="width:15%"><col style="width:17%"><col style="width:40%"></colgroup>
    <thead><tr><th>الأصل</th><th>الدرجة</th><th>المخاطر</th><th>الحكم</th></tr></thead><tbody>
    ${assets.map((asset, index) => `<tr><td><a href="#asset-${index + 1}">${bidi(asset.symbol)}</a></td>
      <td>${bidi(`${asset.score}/300`)}</td><td>${escape(asset.risk)}</td><td>${escape(asset.verdict)}</td></tr>`).join("")}</tbody></table>`;
}

function assetDetail(asset: Opportunity, index: number, cite: Cite) {
  const ref = cite(asset.levelsEvidence);
  const levels = [
    ["منطقة الدخول", asset.entry ? bidi(`${displayNumber(asset.entry.low)}–${displayNumber(asset.entry.high)} ${asset.quote}`) : "غير متاحة"],
    ["مستوى الإبطال", amount(asset.invalidation, asset.quote)],
    ["الأهداف", asset.targets.length ? bidi(`${asset.targets.map(displayNumber).join(" / ")} ${asset.quote}`) : "غير متاحة"],
    ["المسافة إلى الإبطال", amount(asset.invalidationDistancePct, "%")],
    ["العائد إلى المخاطرة", amount(asset.rewardRisk)],
    ["المخاطر", escape(asset.risk)],
  ];
  return `<article class="asset" id="asset-${index + 1}">
    <h3>${bidi(asset.name)} · ${bidi(asset.symbol)}</h3>
    <p class="meta">${bidi(asset.id)} · الدرجة ${bidi(`${asset.score}/300`)} · التغطية ${bidi(`${asset.assessed}/30`)} · ${escape(asset.verdict)}</p>
    <p>السعر المرجعي ${amount(asset.price, "USD")} ${cite(asset.priceEvidence)} ·
      ${escape(SHARIA_LABEL[asset.sharia.status])} ${asset.sharia.evidence ? cite(asset.sharia.evidence) : ""}</p>
    <dl class="levels">${levels.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
    <p class="note">${escape(PLAN_METHOD)} ${ref}</p>
    <ul>${asset.scenarios.map((scenario) => `<li>${escape(scenario)} ${ref}</li>`).join("")}</ul>
    <table aria-label="معايير التقييم"><colgroup><col style="width:51%"><col style="width:18%"><col style="width:15%"><col style="width:16%"></colgroup>
      <thead><tr><th>المعيار</th><th>القراءة</th><th>النقاط</th><th>المصدر</th></tr></thead><tbody>
      ${asset.criteria.map((criterion) => `<tr><td>${escape(criterion.label)}<span class="rule">${escape(criterion.rule)}</span></td>
        <td>${amount(criterion.value)}</td><td>${criterion.points === null ? '<span class="unavailable">بلا نقاط</span>' : bidi(`${criterion.points}/10`)}</td>
        <td>${[criterion.evidence, ...(criterion.inputs ?? [])].map(cite).join(" ")}</td></tr>`).join("")}</tbody>
    </table></article>`;
}

function feedStatus(feeds: FeedStatus[], cite: Cite) {
  return feeds.length ? `<ul aria-label="حالة المصادر العامة">${feeds.map((feed) =>
    `<li>${bidi(feed.evidence.provider)} · ${FEED_LABEL[feed.state]} ${cite(feed.evidence)}</li>`).join("")}</ul>` : "";
}

export function reportPdfDocument(report: MarketReport, fonts = "", sample = false) {
  const { add, sources } = sourceIndex();
  const cite: Cite = (source) => {
    const id = add(source);
    return `<a class="ref" href="#source-${id}" aria-label="المصدر ${id}">[${id}]</a>`;
  };
  const title = report.kind === "market" ? "تحليل السوق الشامل" : REPORT_LABELS[report.kind];
  const showNews = report.kind === "market" || report.kind === "asset";
  const renderSections = () => report.sections.map((section, index) => `<section id="section-${index + 1}">
    <h2>${escape(section.title)}</h2><p>${escape(section.assessment)}</p>
    ${section.metrics.length ? `<table aria-label="${escape(section.title)}"><colgroup><col style="width:57%"><col style="width:27%"><col style="width:16%"></colgroup>
      <thead><tr><th>المؤشر</th><th>القراءة</th><th>المصدر</th></tr></thead><tbody>
      ${section.metrics.map((metric) => `<tr><td>${bidi(metric.label)}${metric.note ? `<small class="metric-note">${escape(metric.note)}</small>` : ""}
        ${metric.prediction ? `<small class="metric-note">${predictionDetails(metric.prediction).map(([label, value]) => `${escape(label)} ${bidi(value)}`).join(" · ")}</small>` : ""}</td>
        <td class="numeric">${amount(metric.value, metric.unit)}${metric.previous === undefined ? "" : `<small class="metric-note">السابق ${amount(metric.previous, metric.unit)}</small>`}</td>
        <td>${[metric.evidence, ...(metric.inputs ?? [])].map(cite).join(" ")}${metric.evidence.stale ? '<small class="metric-note stale">قديمة</small>' : ""}</td></tr>`).join("")}
      </tbody></table>` : ""}</section>`).join("");
  const renderNews = () => showNews ? `<section id="news"><h2>الأخبار</h2><p>${escape(report.newsStatus)} ${cite(report.newsEvidence)}</p>
    ${report.news.length ? `<ul>${report.news.map((item) => `<li>${escape(item.title)} ${cite(item.evidence)}</li>`).join("")}</ul>` : ""}${feedStatus(report.newsSources ?? [], cite)}</section>` : "";
  const coverage = report.coverage;
  const renderScan = () => coverage ? `<section id="coverage">
      <h2>تغطية المسح ${cite(coverage.provider)}</h2>
      <p>${coverage.complete ? "اكتمل مسح نطاق المزود." : "المسح جزئي. النتائج تخص الصفحات المستلمة."} عدد الصفحات ${bidi(coverage.pages)}.</p>
      <dl class="coverage">${([["الأصول المدرجة", coverage.listed], ["المؤهلة", coverage.eligible], ["المرشحة", coverage.shortlisted], ["بتغطية 22 معياراً فأكثر", coverage.assessed]] as const)
        .map(([label, value]) => `<div><dt>${label}</dt><dd>${amount(value)}</dd></div>`).join("")}</dl>
      <p class="note">${escape(coverage.note)}</p>
    </section>` : "";
  const renderAssets = () => report.assets.length ? `<section id="assets"><h2>${report.kind === "asset" ? "تفاصيل الأصل" : "الفرص وتقييم الأصول"}</h2>
    ${report.assets.map((asset, index) => assetDetail(asset, index, cite)).join("")}</section>` : "";
  const focusOnAssets = report.kind === "asset" || report.kind === "opportunities";
  const scan = renderScan();
  const earlyAssets = focusOnAssets ? renderAssets() : "";
  const sections = renderSections();
  const news = renderNews();
  const lateAssets = focusOnAssets ? "" : renderAssets();
  const commentary = report.commentary ? `<section id="commentary"><h2>منشورات وتصريحات عامة</h2>
    ${report.commentary.items.length ? `<ul>${report.commentary.items.map((item) => `<li>${escape(item.title)} ${cite(item.evidence)}</li>`).join("")}</ul>` : ""}
    ${feedStatus(report.commentary.sources, cite)}</section>` : "";
  const synthesis = report.synthesis ? `<section id="synthesis"><h2>فرضيات مساعدة</h2><p class="meta">${bidi(report.synthesis.model)}</p>
    ${report.synthesis.hypotheses.length ? `<ul>${report.synthesis.hypotheses.map((h) => `<li>
      ${escape(h.interpretation)} ${h.sources.map(cite).join(" ")}<br><small>اختبار الفرضية · ${escape(h.check)}</small></li>`).join("")}</ul>`
      : `<p>${report.synthesis.state === "unavailable" ? "تعذّر تشغيل النموذج." : "لم يُرجع النموذج فرضية مستندة إلى الأدلة."}</p>`}</section>` : "";
  const sourcesTable = sources.length ? `<section id="sources"><h2>المصادر وتوقيت البيانات</h2>
    <table aria-label="المصادر وتوقيت البيانات"><colgroup><col style="width:8%"><col style="width:32%"><col style="width:30%"><col style="width:30%"></colgroup>
      <thead><tr><th>رقم</th><th>المصدر</th><th>الرصد</th><th>الجلب</th></tr></thead>
      <tbody>${sources.map((source, index) => `<tr id="source-${index + 1}"><td>${bidi(index + 1)}</td>
        <td>${/^https:\/\//i.test(source.url) ? `<a href="${escape(source.url)}">${bidi(source.provider)}</a>` : bidi(source.provider)}
          ${source.stale ? '<small class="metric-note stale">قديمة</small>' : ""}</td>
        <td>${bidi(dateText(source.observedAt))}</td><td>${bidi(dateText(source.fetchedAt))}</td></tr>`).join("")}</tbody>
    </table></section>` : "";
  const brief = report.brief;
  const next = brief ? `<section class="summary" id="next-step"><h2>الخطوة التالية</h2><p>${escape(brief.nextStep)}</p></section>` : "";
  const contents = [
    ...(coverage ? [["coverage", "تغطية المسح"]] : []),
    ...(earlyAssets ? [["assets", "تفاصيل الأصول"]] : []),
    ...report.sections.map((section, index) => [`section-${index + 1}`, section.title]),
    ...(showNews ? [["news", "الأخبار"]] : []),
    ...(lateAssets ? [["assets", "الفرص وتقييم الأصول"]] : []),
    ...(commentary ? [["commentary", "منشورات وتصريحات"]] : []),
    ...(synthesis ? [["synthesis", "فرضيات مساعدة"]] : []),
    ...(next ? [["next-step", "الخطوة التالية"]] : []),
    ...(sources.length ? [["sources", "المصادر"]] : []),
  ];
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${escape(title)} | CryptoScope AI</title>
    <style>${pdfStyle(fonts)}</style></head><body><main>
    <header class="masthead"><p class="brand"><bdi>CryptoScope AI</bdi></p>
      ${sample ? '<p class="sample">بيانات اصطناعية للمعاينة</p>' : ""}<h1>${escape(title)}${report.kind === "asset" && report.assets[0] ? ` · ${bidi(report.assets[0].symbol)}` : ""}</h1>
      ${report.scope === "browser" ? `<p class="meta">نطاق التقرير · البيانات العامة المتاحة لهذا المتصفح</p>` : ""}
      <p class="meta"><span>وقت إنشاء التقرير ${bidi(dateText(report.createdAt))}</span>${report.kind === "predictions" ? "" : `<span>الفلترة الشرعية ${report.shariaOnly ? "مفعّلة" : "متوقفة"}</span><span>منظور السبوت</span>`}</p>
    </header>
    <section class="summary"><h2>الخلاصة</h2><p>${escape(report.verdict)}</p>
      ${brief ? `<p class="meta">الثقة بالقراءات ${escape(brief.quality)} · ${escape(brief.basis)}</p>
        ${brief.risks.length ? `<ul aria-label="المخاطر">${brief.risks.map((risk) => `<li>${escape(risk)}</li>`).join("")}</ul>` : ""}` : ""}</section>
    ${summaryTable(report.assets)}
    ${contents.length ? `<nav aria-label="أقسام التقرير">${contents.map(([id, label]) => `<a href="#${id}">${escape(label)}</a>`).join("")}</nav>` : ""}
    ${scan}${earlyAssets}${sections}${news}${lateAssets}${commentary}${synthesis}${next}${sourcesTable}
    </main></body></html>`;
}
