import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { HttpError } from "@/lib/errors";
import { reportPdfDocument } from "./pdf-document";
import type { MarketReport } from "./types";

let active = 0;

export async function renderPdf(report: MarketReport, options: { sample?: boolean } = {}): Promise<Buffer> {
  if (active >= 2) throw new HttpError(429, "خدمة PDF مشغولة. حاول بعد لحظات.");
  active++;
  try {
    const executablePath = process.env.MARKET_CHROMIUM_PATH || "/usr/bin/chromium";
    const families = [["arabic", "PlexArabic"], ["latin", "PlexLatin"]] as const;
    const fonts = await Promise.all(families.flatMap(([subset, family]) => [400, 600].map(async (weight) => {
      const path = join(process.cwd(), "node_modules/@fontsource/ibm-plex-sans-arabic/files", `ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2`);
      const font = (await readFile(path)).toString("base64");
      return `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${font}) format('woff2')}`;
    })));
    const browser = await chromium.launch({ executablePath, timeout: 20_000, chromiumSandbox: process.env.MARKET_CHROMIUM_NO_SANDBOX !== "true" });
    try {
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.route("**/*", (route) => route.abort());
      await page.setContent(reportPdfDocument(report, fonts.join("\n"), options.sample), { timeout: 15_000 });
      return await page.pdf({
        format: "A4", printBackground: true, tagged: true, outline: true,
        margin: { top: "13mm", bottom: "16mm", left: "13mm", right: "13mm" },
        displayHeaderFooter: true, headerTemplate: "<span></span>",
        footerTemplate: '<div style="width:100%;text-align:center;font:9px Arial;color:#506070"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      });
    } finally {
      await browser.close();
    }
  } finally {
    active--;
  }
}
