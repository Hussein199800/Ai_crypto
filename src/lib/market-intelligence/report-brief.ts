import { displayNumber } from "./format";
import type { Coverage, Metric, Opportunity, ReportBrief, ReportKind, Section } from "./types";

const marketKeys = ["DGS10", "SP500", "VIXCLS", "stable-week", "market-change", "btc-share", "usdt-share"];
const liquidityKeys = ["stable-week", "BTC-spread", "ETH-spread", "BTC-oi-change", "BTC-etf-five"];

function measured(metric: Metric | undefined): metric is Metric & { value: number } {
  return metric?.value != null && Boolean(metric.evidence.fetchedAt) && !metric.evidence.stale;
}

function assetBrief(asset: Opportunity, shariaOnly: boolean): ReportBrief {
  const hasLevels = Boolean(asset.levelsEvidence.observedAt) && !asset.levelsEvidence.stale;
  const enough = asset.assessed >= 22 && hasLevels && !asset.priceEvidence.stale;
  const quality = !enough ? "محدودة" : asset.assessed >= 26 ? "جيدة" : "متوسطة";
  const review = shariaOnly && asset.sharia.status !== "approved";
  const risks = [
    `المخاطر الفنية ${asset.risk} وفق الشموع ومستويات الإبطال المتاحة.`,
    ...(!enough ? ["التغطية الفنية أو الأساسية غير كافية للاستناد إلى خطة دخول."] : []),
    ...(asset.sharia.status === "unreviewed" ? ["مراجعة شرعية سارية غير متاحة لهذا الأصل."] : []),
  ];
  const nextStep = review ? "تحقق من أهلية الأصل وفق سجل المراجعة الشرعية المعتمد."
    : !enough ? "أعد تقييم الأصل بعد وصول شموع أربع ساعات مكتملة وقراءات أساسية حديثة."
      : asset.entry
        ? `راقب إغلاق أربع ساعات عند نطاق ${displayNumber(asset.entry.low)}–${displayNumber(asset.entry.high)} ${asset.quote} قبل إعادة تقييم الدخول.`
        : "أعد تقييم الأصل عند ظهور دعم قابل للقياس ومستوى إبطال واضح.";
  return { quality, basis: `${asset.assessed} معياراً متاحاً من 30 مع حداثة الشموع والسعر المرجعي.`, risks, nextStep };
}

export function buildReportBrief(kind: ReportKind, sections: Section[], assets: Opportunity[], coverage: Coverage | null, shariaOnly: boolean): ReportBrief | undefined {
  if (kind === "asset" && assets[0]) return assetBrief(assets[0], shariaOnly);
  if (kind === "predictions") return undefined;
  const metrics = new Map(sections.flatMap((s) => s.metrics).map((m) => [m.key, m]));
  const keys = kind === "liquidity" ? liquidityKeys : marketKeys;
  const count = keys.filter((key) => measured(metrics.get(key))).length;
  const market = metrics.get("market-change"), stable = metrics.get("stable-week");
  const conflict = measured(market) && measured(stable) && market.value * stable.value < 0;
  const risks = [
    ...(coverage && !coverage.complete ? ["تغطية المسح جزئية وقد تتغير القائمة عند استكمال نطاق المزود."] : []),
    ...(conflict ? ["تغير القيمة السوقية اليومي يعاكس تغير معروض العملات المستقرة الأسبوعي. الإشارتان تغطيان فترتين مختلفتين."] : []),
    ...(count < keys.length ? ["بعض القراءات المرجعية غائبة أو قديمة، وتظهر حالتها في الجداول."] : []),
  ];
  const quality = count < Math.ceil(keys.length / 2) ? "محدودة" : count < keys.length || !!(coverage && !coverage.complete) ? "متوسطة" : "جيدة";
  const nextStep = !measured(stable) ? "أعد قياس تغير معروض العملات المستقرة عندما تتوفر القراءة الأسبوعية الحديثة."
    : coverage && !coverage.complete ? "أعد المسح عند عودة تغطية المزود قبل الاعتماد على ترتيب الفرص."
      : kind === "liquidity" && !measured(metrics.get("BTC-etf-five")) ? "راجع صافي تدفقات صناديق بيتكوين بعد نشر بيانات آخر جلسة."
        : kind === "liquidity" ? "قارن تدفقات الصناديق بالمعروض المستقر عند وصول القراءة التالية."
          : "راقب ما إذا كان تغير القيمة السوقية يتوافق مع اتجاه المعروض المستقر في التقرير التالي.";
  return { quality, basis: `${count} من ${keys.length} قراءات مرجعية متاحة وحديثة.`, risks, nextStep };
}
