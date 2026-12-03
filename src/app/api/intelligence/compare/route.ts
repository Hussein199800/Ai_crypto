import { z } from "zod";
import { handleApiError, HttpError, jsonOk } from "@/lib/api";
import { getArchived, latestComparable } from "@/lib/market-intelligence/archive";
import { compareReports } from "@/lib/market-intelligence/compare";
import { REPORT_KINDS } from "@/lib/market-intelligence/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const a = params.get("a");
    const b = params.get("b");
    if (Boolean(a) !== Boolean(b)) throw new HttpError(400, "اختر تقريرين للمقارنة.");
    const [first, second] = a && b
      ? await Promise.all([getArchived(a), getArchived(b)])
      : await latestComparable(z.enum(REPORT_KINDS).parse(params.get("kind") ?? "market"), params.get("sharia") === "true");
    return jsonOk(compareReports(first, second));
  } catch (error) {
    return handleApiError(error, "GET intelligence comparison");
  }
}
