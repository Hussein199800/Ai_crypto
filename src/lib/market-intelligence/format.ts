import { REPORT_LABELS, type Evidence, type MarketReport, type PredictionQuote } from "./types";

const number = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 7 });
export const displayNumber = (value: number | null | undefined) => value == null ? "غير متاح" : number.format(value);
export const dateText = (date: string | null) => date ? date.replace("T", " ").slice(0, 16) + " UTC" : "غير متاح";

export function sourceText(src: Evidence) {
  return `${src.provider} · الرصد ${dateText(src.observedAt)} · الجلب ${dateText(src.fetchedAt)}${src.stale ? " · قديمة" : ""}`;
}

export const PLAN_METHOD = "الدخول من الدعم الأول حتى مسافة ATR(14) أو السعر المرجعي للشموع، أيهما أقرب. الإبطال أسفل الدعم بمقدار ATR. تُقاس نسبة العائد إلى المخاطرة من الحد الأعلى للدخول إلى الهدف الأول والإبطال.";

export const FEED_LABEL = {
  available: "متاح", unavailable: "تعذر الجلب", notConfigured: "يتطلب إعداد الوصول",
};

export const SHARIA_LABEL = {
  approved: "مراجعة سارية تجيز الإدراج", excluded: "مستبعد في سجل المراجعات", unreviewed: "مراجعة سارية غير متاحة",
};

export function predictionDetails(quote: PredictionQuote): [string, string][] {
  return [
    ["إغلاق العقد", dateText(quote.closesAt)],
    ["أفضل طلب شراء «نعم»", `${displayNumber(quote.yesBidPct)}%`],
    ["أفضل عرض بيع «نعم»", `${displayNumber(quote.yesAskPct)}%`],
    ["الفارق", `${displayNumber(quote.yesAskPct - quote.yesBidPct)} نقطة مئوية`],
    ["حجم 24 ساعة", `${displayNumber(quote.volume24h)} ${quote.volumeUnit}`],
    ["السيولة المنشورة", quote.liquidityUsd === null ? "غير متاحة" : `${displayNumber(quote.liquidityUsd)} USD`],
  ];
}

export function sourceIndex() {
  const sources: Evidence[] = [];
  const numbers = new Map<string, number>();
  return {
    sources,
    add(source: Evidence) {
      const key = JSON.stringify([source.provider, source.url, source.observedAt, source.fetchedAt, Boolean(source.stale)]);
      const index = numbers.get(key);
      if (index !== undefined) return index;
      sources.push(source);
      numbers.set(key, sources.length);
      return sources.length;
    },
  };
}

export function reportText(report: MarketReport) {
  const { coverage, sections, assets, news } = report;
  const lines = [
    `CryptoScope AI | ${REPORT_LABELS[report.kind]}`,
    dateText(report.createdAt),
    ...(report.scope === "browser" ? ["نطاق التقرير · البيانات العامة المتاحة لهذا المتصفح"] : []),
    ...(report.kind === "predictions" ? [] : ["منظور التقرير · التداول الفوري (سبوت)"]),
    `الحكم النهائي · ${report.verdict}`,
    ...(report.brief ? [
      `الثقة بالقراءات · ${report.brief.quality} · ${report.brief.basis}`,
      ...report.brief.risks.map((risk) => `المخاطر · ${risk}`),
    ] : []),
    ...(report.kind === "predictions" ? [] : [`الفلترة الشرعية · ${report.shariaOnly ? "مفعلة" : "متوقفة"}`]),
  ];
  const { sources, add } = sourceIndex();
  const cite = (src: Evidence) => `[${add(src)}]`;
  if (coverage) lines.push("", "تغطية المسح",
    `${coverage.listed} مدرجاً · ${coverage.eligible} مؤهلاً · ${coverage.shortlisted} مرشحاً · ${coverage.assessed} بتغطية 22 معياراً أو أكثر ${cite(coverage.provider)}`,
    coverage.note);
  for (const section of sections) {
    lines.push("", section.title, section.assessment);
    for (const m of section.metrics) {
      const current = m.value === null ? "غير متاح" : [displayNumber(m.value), m.unit].filter(Boolean).join(" ");
      lines.push(`${m.label} · ${current}${m.previous === undefined ? "" : ` · السابق ${displayNumber(m.previous)}`} ${[m.evidence, ...(m.inputs ?? [])].map(cite).join(" ")}${m.note ? ` · ${m.note}` : ""}`);
      if (m.prediction) lines.push(predictionDetails(m.prediction).map(([label, value]) => `${label} ${value}`).join(" · "));
    }
  }
  if (report.kind === "asset" || report.kind === "market") {
    lines.push("", "الأخبار", `${report.newsStatus} ${cite(report.newsEvidence)}`);
    for (const item of news) lines.push(`${item.title} ${cite(item.evidence)}`);
    for (const feed of report.newsSources ?? []) lines.push(`${FEED_LABEL[feed.state]} ${cite(feed.evidence)}`);
  }
  for (const asset of assets) {
    const levelSource = cite(asset.levelsEvidence);
    lines.push(
      "",
      `${asset.name} · ${asset.symbol} · ${asset.id}`,
      `${asset.score}/300 · تغطية ${asset.assessed}/30 · ${asset.verdict}`,
      `السعر المرجعي ${displayNumber(asset.price)} USD ${cite(asset.priceEvidence)}`,
      `المراجعة الشرعية · ${SHARIA_LABEL[asset.sharia.status]}${asset.sharia.evidence ? ` ${cite(asset.sharia.evidence)}` : ""}`,
      `المخاطر · ${asset.risk} ${levelSource}`,
      `منطقة الدخول · ${asset.entry ? `${displayNumber(asset.entry.low)} إلى ${displayNumber(asset.entry.high)} ${asset.quote}` : "غير متاحة"} ${levelSource}`,
      `الإبطال · ${displayNumber(asset.invalidation)}${asset.invalidation === null ? "" : ` ${asset.quote}`} ${levelSource}`,
      `الأهداف · ${asset.targets.length ? `${asset.targets.map(displayNumber).join("، ")} ${asset.quote}` : "غير متاحة"} ${levelSource}`,
      `المسافة إلى الإبطال % · ${displayNumber(asset.invalidationDistancePct)} ${levelSource}`,
      `العائد إلى المخاطرة عند الهدف الأول · ${displayNumber(asset.rewardRisk)} ${levelSource}`,
      `${PLAN_METHOD} ${levelSource}`,
      ...asset.scenarios.map((scenario) => `${scenario} ${levelSource}`),
      "معايير التقييم",
      ...asset.criteria.map((c) => `${c.label} · ${displayNumber(c.value)} · ${c.points === null ? "بلا نقاط" : `${c.points}/10`} · ${c.rule} ${[c.evidence, ...(c.inputs ?? [])].map(cite).join(" ")}`),
    );
  }
  if (report.commentary) {
    lines.push("", "منشورات وتصريحات عامة");
    for (const item of report.commentary.items) lines.push(`${item.title} ${cite(item.evidence)}`);
    for (const feed of report.commentary.sources) lines.push(`${FEED_LABEL[feed.state]} ${cite(feed.evidence)}`);
  }
  if (report.synthesis) {
    const layer = report.synthesis;
    lines.push("", `فرضيات مساعدة · ${layer.provider} · ${layer.model}`);
    if (!layer.hypotheses.length) lines.push(layer.state === "unavailable" ? "تعذر تشغيل النموذج." : "لم يُرجع النموذج فرضية مستندة إلى الأدلة.");
    for (const h of layer.hypotheses) lines.push(`${h.interpretation} ${h.sources.map(cite).join(" ")}`, `اختبار الفرضية · ${h.check}`);
  }
  if (report.brief) lines.push("", "الخطوة التالية", report.brief.nextStep);
  lines.push("", "المصادر وتوقيت البيانات", ...sources.map((src, i) => `[${i + 1}] ${sourceText(src)}\n${src.url}`));
  return lines.join("\n");
}
