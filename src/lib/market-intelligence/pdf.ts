import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { HttpError } from "@/lib/errors";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function renderLine(line: string) {
  if (!line) return "&nbsp;";
  if (/^https:\/\/\S+$/i.test(line)) return `<a dir="ltr" href="${escape(line)}">${escape(line)}</a>`;
  return escape(line);
}

let active = 0;
export async function renderPdf(text: string): Promise<Buffer> {
  if (active >= 2) throw new HttpError(429, "خدمة PDF مشغولة. حاول بعد لحظات.");
  active++;
  try {
    const executablePath = process.env.MARKET_CHROMIUM_PATH || "/usr/bin/chromium";
    const fontPath = join(process.cwd(), "node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2");
    const font = (await readFile(fontPath)).toString("base64");
    const browser = await chromium.launch({ executablePath, timeout: 20_000, chromiumSandbox: process.env.MARKET_CHROMIUM_NO_SANDBOX !== "true" });
    try {
      const page = await browser.newPage({ javaScriptEnabled: false });
      await page.route("**/*", (route) => route.abort());
      await page.setContent(`<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8">
<style>
  @font-face{font-family:Plex;src:url(data:font/woff2;base64,${font}) format('woff2')}
  body{font:11pt/1.55 Plex,Arial,sans-serif;color:#19212e}
  p{margin:0;overflow-wrap:anywhere;unicode-bidi:plaintext;white-space:pre-wrap;break-inside:avoid}
  a{color:#005db8}
  header{font-size:16pt;margin:0 0 12pt;color:#005db8}
</style>
<header>CryptoScope AI</header>
${text.split("\n").map((line) => `<p>${renderLine(line)}</p>`).join("")}</html>`, { timeout: 15_000 });
      return await page.pdf({
        format: "A4", printBackground: true,
        margin: { top: "15mm", bottom: "16mm", left: "14mm", right: "14mm" },
        displayHeaderFooter: true, headerTemplate: "<span></span>",
        footerTemplate: '<div style="width:100%;text-align:center;font:9px Arial;color:#64748b"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      });
    } finally {
      await browser.close();
    }
  } finally {
    active--;
  }
}
