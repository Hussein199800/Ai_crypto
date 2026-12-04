import { pagesReadings } from "./pages-readings";
import { z } from "zod";
import { HttpError } from "@/lib/errors";
import { REPORT_KINDS, type ArchiveItem, type MarketReport } from "@/lib/market-intelligence/types";
import { rateLimit } from "@/lib/security/rate-limit";
import { getBrowserProvider } from "./provider";

const key = "cryptoscope:intelligence:v1";
const input = z.object({
  requestId: z.string().uuid(),
  kind: z.enum(REPORT_KINDS),
  query: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$/).optional(),
}).refine((value) => (value.kind === "asset") === Boolean(value.query), "أدخل رمز العملة أو معرّف CoinGecko.");

interface Saved {
  info: ArchiveItem;
  report: MarketReport;
}

function readArchive(): Saved[] {
  try {
    const records: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(records) ? records.filter((row): row is Saved => Boolean(row?.info?.id && row.report?.version === 1)) : [];
  } catch {
    return [];
  }
}

function save(entry: Saved) {
  const previous = readArchive().filter((row) => row.info.id !== entry.info.id);
  for (let count = Math.min(previous.length, 19); count >= 0; count--) {
    try {
      localStorage.setItem(key, JSON.stringify([entry, ...previous.slice(0, count)]));
      return;
    } catch { /* Retry with fewer archived entries. */ }
  }
  throw new HttpError(507, "تعذّر حفظ التقرير في المتصفح. تحقق من مساحة التخزين.");
}

function archived(id: string | null, archive: Saved[]) {
  const entry = archive.find((row) => row.info.id === id);
  if (!entry) throw new HttpError(404, "التقرير غير موجود في هذا المتصفح.");
  return entry;
}

const ongoing = new Map<string, Promise<Saved>>();

export async function localIntelligence(method: string, url: URL, body: unknown) {
  const parts = url.pathname.split("/").filter(Boolean);
  const archive = readArchive();
  if (method === "POST" && parts.length === 2) {
    const request = input.parse(body);
    const id = `local-${request.requestId}`;
    const existing = archive.find((row) => row.info.id === id);
    if (existing) {
      if (existing.info.kind !== request.kind || existing.info.query !== (request.query ?? null)) {
        throw new HttpError(409, "معرّف الطلب مستخدم لتحليل مختلف.");
      }
      return existing;
    }
    const pending = ongoing.get(id);
    if (pending) return pending;
    if (ongoing.size) throw new HttpError(429, "هناك تحليل يعمل في المتصفح.");
    if (!rateLimit("browser:intelligence", 3, 60_000).ok) throw new HttpError(429, "انتظر دقيقة قبل إعادة التحليل.");
    const task = Promise.all([import("@/lib/market-intelligence/engine"), getBrowserProvider(), pagesReadings()])
      .then(([{ analyseMarket }, provider, published]) =>
        analyseMarket(provider, { kind: request.kind, query: request.query, shariaOnly: false }, { browser: true, publishedSections: published?.sections, publishedNews: published ? async () => published.news : undefined }))
      .then((report) => {
        const info: ArchiveItem = { id, createdAt: report.createdAt, kind: report.kind, query: report.query, shariaOnly: false, verdict: report.verdict, origin: "browser" };
        const result = { info, report };
        save(result);
        return result;
      }).finally(() => ongoing.delete(id));
    ongoing.set(id, task);
    return task;
  }
  if (method === "GET" && parts[2] === "compare") {
    const { compareReports } = await import("@/lib/market-intelligence/compare");
    return compareReports(archived(url.searchParams.get("a"), archive), archived(url.searchParams.get("b"), archive));
  }
  if (method === "GET" && parts[2]) return archived(decodeURIComponent(parts[2]), archive);
  if (method === "GET" && parts.length === 2) return { reports: archive.map(({ info }) => info), next: null };
  throw new HttpError(404, "مسار التحليل غير متاح.");
}
