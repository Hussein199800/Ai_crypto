import { HttpError } from "@/lib/errors";
import { dateText, displayNumber } from "./format";
import type { ArchiveItem, Evidence, MarketReport } from "./types";

interface Archived {
  info: ArchiveItem;
  report: MarketReport;
}

export function compareReports(left: Archived, right: Archived) {
  const [recent, previous] = left.info.createdAt >= right.info.createdAt ? [left, right] : [right, left];
  if (recent.info.id === previous.info.id) throw new HttpError(400, "اختر تقريرين مختلفين.");
  const a = recent.report;
  const b = previous.report;
  if (a.version !== b.version || a.kind !== b.kind || a.shariaOnly !== b.shariaOnly ||
    (a.kind === "asset" && a.assets[0]?.id !== b.assets[0]?.id)) {
    throw new HttpError(422, "اختر تقريرين من النوع والفلترة نفسيهما وللعملة نفسها عند المقارنة.");
  }

  const comparable = (one: Evidence, two: Evidence) => one.provider === two.provider && one.url === two.url && !one.stale && !two.stale;
  const before = new Map(b.sections.flatMap((s) => s.metrics).map((m) => [m.key, m]));
  const metrics = a.sections.flatMap((s) => s.metrics).flatMap((m) => {
    const prior = before.get(m.key);
    if (!prior || !comparable(m.evidence, prior.evidence) || m.unit !== prior.unit || m.value === null || prior.value === null ||
        m.prediction?.closesAt !== prior.prediction?.closesAt) return [];
    return [{ key: m.key, label: m.label, unit: m.unit, current: m.value, previous: prior.value,
      delta: m.value - prior.value, deltaUnit: m.unit === "%" ? "نقطة مئوية" : m.unit, currentSource: m.evidence, previousSource: prior.evidence }];
  });
  const oldAssets = new Map(b.assets.map((asset) => [asset.id, asset]));
  const newAssets = new Set(a.assets.map((asset) => asset.id));
  const added = a.assets.filter((asset) => !oldAssets.has(asset.id)).map(({ id, symbol }) => ({ id, symbol }));
  const removed = b.assets.filter((asset) => !newAssets.has(asset.id)).map(({ id, symbol }) => ({ id, symbol }));
  const assets = a.assets.flatMap((asset) => {
    const prior = oldAssets.get(asset.id);
    if (!prior) return [];
    const comparableScore = asset.criteria.length === prior.criteria.length && asset.criteria.every((c, i) => {
      const was = prior.criteria[i];
      return c.id === was.id && (c.points === null ? was.points === null : was.points !== null &&
        comparable(c.evidence, was.evidence) && (c.inputs?.length ?? 0) === (was.inputs?.length ?? 0) &&
        (c.inputs ?? []).every((source, j) => comparable(source, was.inputs![j])));
    });
    return [{ id: asset.id, symbol: asset.symbol, current: asset.score, previous: prior.score,
      currentCoverage: asset.assessed, previousCoverage: prior.assessed,
      delta: comparableScore ? asset.score - prior.score : null }];
  });
  const text = [
    "مقارنة تقريرين",
    `الحالي · ${dateText(recent.info.createdAt)} · ${recent.info.verdict}`,
    `السابق · ${dateText(previous.info.createdAt)} · ${previous.info.verdict}`,
    "",
    ...(metrics.length ? metrics.map((m) => `${m.label} · ${displayNumber(m.previous)} ← ${displayNumber(m.current)} · الفرق ${displayNumber(m.delta)} ${m.deltaUnit || ""}\n${m.currentSource.provider} · الرصد ${dateText(m.previousSource.observedAt)} / ${dateText(m.currentSource.observedAt)} · ${m.currentSource.url}`) : ["لا توجد قراءات رقمية متطابقة المصدر وحديثة للمقارنة."]),
    ...assets.map((asset) => `${asset.symbol} · ${asset.previous}/300 ← ${asset.current}/300 · التغطية ${asset.previousCoverage}/30 ← ${asset.currentCoverage}/30 · فرق النقاط ${displayNumber(asset.delta)}`),
    ...(added.length ? [`دخل القائمة الحالية · ${added.map((asset) => asset.symbol).join("، ")}`] : []),
    ...(removed.length ? [`خرج من القائمة الحالية · ${removed.map((asset) => asset.symbol).join("، ")}`] : []),
  ].join("\n");
  return { recent: recent.info, previous: previous.info, metrics, assets, added, removed, text };
}
