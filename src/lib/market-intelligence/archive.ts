import { createHash, timingSafeEqual } from "node:crypto";
import type { MarketIntelligenceReport, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma as db } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { getMarketDataProvider } from "@/lib/providers";
import { analyseMarket, type AnalysisRequest } from "./engine";
import { readFile } from "node:fs/promises";
import { shariaReviewsSchema } from "./sharia";
import { oldBitcoinActivity } from "./bitcoin-activity";
import { publishedNews, publicStatements } from "./publications";
import { synthesise } from "./synthesis";

async function loadShariaReviews() {
  const path = process.env.SHARIA_REVIEW_FILE;
  if (!path) return null;
  try {
    return shariaReviewsSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch {
    return null;
  }
}

import type { ArchiveItem, MarketReport, ReportKind } from "./types";

type ReportColumns = Pick<MarketIntelligenceReport, "id" | "createdAt" | "kind" | "query" | "shariaOnly" | "verdict" | "origin">;
const columns = { id: true, createdAt: true, kind: true, query: true, shariaOnly: true, verdict: true, origin: true } as const;
const idSchema = z.string().regex(/^c[a-z0-9]{24}$/);
export const validReportId = (value: string) => idSchema.safeParse(value).success;

function summary(row: ReportColumns): ArchiveItem {
  return { ...row, kind: row.kind as ReportKind, createdAt: row.createdAt.toISOString() };
}

export function botTokenMatches(header: string | null, secret = process.env.MARKET_BOT_SHARED_SECRET): boolean {
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer ")) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}

type Origin = "web" | "telegram";
type StoredReport = { info: ArchiveItem; report: MarketReport };
const active = new Map<string, { input: AnalysisRequest; task: Promise<StoredReport> }>();

function assertSame(stored: Pick<AnalysisRequest, "kind" | "shariaOnly"> & { query?: string | null }, input: AnalysisRequest) {
  if (stored.kind !== input.kind || stored.shariaOnly !== input.shariaOnly || (stored.query ?? null) !== (input.query ?? null)) {
    throw new HttpError(409, "معرّف الطلب مستخدم لتحليل مختلف.");
  }
}

function unwrap(row: MarketIntelligenceReport) {
  return { info: summary(row), report: row.data as unknown as MarketReport };
}

export async function generateArchived(input: AnalysisRequest, origin: Origin, owner: string, requestId: string) {
  const requestKey = createHash("sha256").update(JSON.stringify([origin, owner, requestId])).digest("hex");
  const existing = await db.marketIntelligenceReport.findUnique({ where: { requestKey } });
  if (existing) {
    assertSame({ ...existing, kind: existing.kind as ReportKind }, input);
    return unwrap(existing);
  }
  const pending = active.get(requestKey);
  if (pending) {
    assertSame(pending.input, input);
    return pending.task;
  }
  if (active.size >= 2) throw new HttpError(429, "المحرك مشغول بتحليلين. أعد المحاولة بعد اكتمالهما.");
  const task = analyseMarket(getMarketDataProvider(), input, { loadShariaReviews, publishedNews, publicStatements, bitcoinActivity: oldBitcoinActivity }).then(async (report) => {
    const insight = input.kind === "market" ? await synthesise(report) : undefined;
    if (insight) report.synthesis = insight;
    const row = await db.marketIntelligenceReport.upsert({
      where: { requestKey },
      update: {},
      create: {
        requestKey, origin, kind: input.kind, query: input.query ?? null,
        shariaOnly: input.shariaOnly, createdAt: new Date(report.createdAt), verdict: report.verdict,
        data: report as unknown as Prisma.InputJsonValue,
      },
    });
    assertSame({ ...row, kind: row.kind as ReportKind }, input);
    return unwrap(row);
  }).finally(() => { active.delete(requestKey); });
  active.set(requestKey, { task, input });
  return task;
}

export async function listArchive(kind?: ReportKind, cursor?: string, limit = 20) {
  const rows = await db.marketIntelligenceReport.findMany({
    where: kind ? { kind } : undefined,
    select: columns,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    take: limit + 1,
  });
  return { reports: rows.slice(0, limit).map(summary), next: rows.length > limit ? rows[limit - 1].id : null };
}

export async function getArchived(id: string) {
  if (!validReportId(id)) throw new HttpError(404, "التقرير غير موجود.");
  const row = await db.marketIntelligenceReport.findUnique({ where: { id } });
  if (!row) throw new HttpError(404, "التقرير غير موجود.");
  return unwrap(row);
}

export async function latestComparable(kind: ReportKind, shariaOnly: boolean) {
  const rows = await db.marketIntelligenceReport.findMany({
    where: { kind, shariaOnly, query: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 2,
  });
  if (rows.length < 2) throw new HttpError(404, "يلزم تقريران من النوع والفلترة نفسيهما.");
  return rows.map(unwrap) as [StoredReport, StoredReport];
}
