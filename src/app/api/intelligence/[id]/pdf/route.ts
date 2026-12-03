import { handleApiError, HttpError } from "@/lib/api";
import { getArchived } from "@/lib/market-intelligence/archive";
import { reportText } from "@/lib/market-intelligence/format";
import { renderPdf } from "@/lib/market-intelligence/pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { report } = await getArchived(id);
    const bytes = await renderPdf(reportText(report)).catch((error) => {
      if (error instanceof HttpError) throw error;
      throw new HttpError(503, "تعذر توليد PDF. التقرير النصي محفوظ في الأرشيف.");
    });
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cryptoscope-${id}.pdf"`,
      "Cache-Control": "public, max-age=3600",
    } });
  } catch (error) {
    return handleApiError(error, "GET intelligence PDF");
  }
}
