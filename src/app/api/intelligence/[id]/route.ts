import { handleApiError, jsonOk } from "@/lib/api";
import { getArchived } from "@/lib/market-intelligence/archive";
import { reportText } from "@/lib/market-intelligence/format";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const result = await getArchived(id);
    return jsonOk({ ...result, text: reportText(result.report) });
  } catch (error) {
    return handleApiError(error, "GET archived intelligence");
  }
}
