import { REPORT_LABELS, type Evidence, type MarketReport } from "./types";

const number = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 7 });
export const displayNumber = (value: number | null | undefined) => value == null ? "غير متاح" : number.format(value);
export const dateText = (date: string | null) => date ? date.replace("T", " ").slice(0, 16) + " UTC" : "غير متاح";

export function sourceText(src: Evidence) {
  return `${src.provider} · الرصد ${dateText(src.observedAt)} · الجلب ${dateText(src.fetchedAt)}${src.stale ? " · قديمة" : ""}`;
}

export const PLAN_METHOD = "الدخول من الدعم الأول حتى مسافة ATR(14) أو السعر المرجعي للشموع، أيهما أقرب. الإبطال أسفل الدعم بمقدار ATR. تُقاس نسبة العائد إلى المخاطرة من الحد الأعلى للدخول إلى الهدف الأول والإبطال.";

export const SHARIA_LABEL = {
  approved: "مراجعة سارية تجيز الإدراج", excluded: "مستبعد في سجل المراجعات", unreviewed: "مراجعة سارية غير متاحة",
};

export function reportText(report: MarketReport) {
  const { coverage, sections, assets, news } = report;
  const lines = [
    `CryptoScope AI | ${REPORT_LABELS[report.kind]}`,
    dateText(report.createdAt),
    `الحكم النهائي · ${report.verdict}`,
    `الفلترة الشرعية · ${report.shariaOnly ? "مفعلة" : "متوقفة"}`,
  ];
  const sources: Evidence[] = [];
  const index = new Map<string, number>();
  function cite(src: Evidence) {
    const key = JSON.stringify(src);
    let n = index.get(key);
    if (n === undefined) {
      sources.push(src);
      n = sources.length;
      index.set(key, n);
    }
    return `[${n}]`;
  }
  if (coverage) lines.push("", "تغطية المسح",
    `${coverage.listed} مدرجاً · ${coverage.eligible} مؤهلاً · ${coverage.shortlisted} مرشحاً · ${coverage.assessed} بتغطية 22 معياراً أو أكثر ${cite(coverage.provider)}`,
    coverage.note);
  for (const section of sections) {
    lines.push("", section.title, section.assessment);
    for (const m of section.metrics) {
      const current = m.value === null ? "غير متاح" : [displayNumber(m.value), m.unit].filter(Boolean).join(" ");
      lines.push(`${m.label} · ${current}${m.previous === undefined ? "" : ` · السابق ${displayNumber(m.previous)}`} ${cite(m.evidence)}${m.note ? ` · ${m.note}` : ""}`);
    }
  }
  if (report.kind === "asset" || report.kind === "market") {
    lines.push("", "الأخبار", `${report.newsStatus} ${cite(report.newsEvidence)}`);
    for (const item of news) lines.push(`${item.title} ${cite(item.evidence)}`);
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
  lines.push("", "المصادر وتوقيت البيانات", ...sources.map((src, i) => `[${i + 1}] ${sourceText(src)}\n${src.url}`));
  return lines.join("\n");
}
