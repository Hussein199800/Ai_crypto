import { z } from "zod";
import { assertSameOrigin, handleApiError, HttpError, jsonOk, readJson } from "@/lib/api";
import { getViewer } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/rate-limit";
import { botTokenMatches, generateArchived, listArchive, validReportId } from "@/lib/market-intelligence/archive";
import { reportText } from "@/lib/market-intelligence/format";
import { REPORT_KINDS } from "@/lib/market-intelligence/types";

export const runtime = "nodejs";
export const maxDuration = 360;
export const dynamic = "force-dynamic";

const kind = z.enum(REPORT_KINDS);
const payload = z.object({
  kind,
  query: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,99}$/).optional(),
  shariaOnly: z.boolean().default(false),
  requestId: z.string().uuid(),
}).strict().refine((p) => (p.kind === "asset") === Boolean(p.query), { message: "أدخل رمز العملة أو معرّف CoinGecko عند اختيار تحليل عملة." });

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const cursor = params.get("cursor") ?? undefined;
    if (cursor && !validReportId(cursor)) throw new HttpError(400, "مؤشر الأرشيف غير صالح.");
    return jsonOk(await listArchive(kind.optional().parse(params.get("kind") ?? undefined), cursor));
  } catch (error) {
    return handleApiError(error, "GET intelligence");
  }
}

export async function POST(req: Request) {
  try {
    const token = req.headers.get("authorization");
    const bot = botTokenMatches(token);
    if (token && !bot) throw new HttpError(401, "رمز ربط البوت غير صالح.");
    if (!bot) assertSameOrigin(req);
    const owner = bot ? "control-bot" : (await getViewer())?.id;
    if (!owner) throw new HttpError(401, "سجّل الدخول لإنشاء تقرير.");
    const { requestId, ...input } = payload.parse(await readJson(req));
    if (input.kind === "predictions") input.shariaOnly = false;
    const limit = rateLimit(`intelligence:${owner}`, bot ? 12 : 6, 10 * 60_000);
    if (!limit.ok) throw new HttpError(429, "بلغت حد طلبات التحليل. حاول بعد دقائق.");
    const result = await generateArchived(input, bot ? "telegram" : "web", owner, requestId);
    return jsonOk({ ...result, text: reportText(result.report) });
  } catch (error) {
    return handleApiError(error, "POST intelligence");
  }
}
