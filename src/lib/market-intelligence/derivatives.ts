import { z } from "zod";
import { DAY, change, evidence, metric, nullable, numeric, ratio, request, timestamp } from "./observations";
import type { Section } from "./types";

const coins = ["BTC", "ETH"] as const;
const cgBase = "https://open-api-v4.coinglass.com/api";
const binanceBase = "https://fapi.binance.com";
const fundingDoc = "https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Mark-Price";
const oiDoc = "https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Open-Interest-Statistics";
const liquidationDoc = "https://docs.coinglass.com/reference/aggregated-liquidation-history";
const optionsDoc = "https://docs.deribit.com/api-reference/market-data/public-get_book_summary_by_currency";

const fundingSchema = z.object({ lastFundingRate: z.string(), markPrice: z.string(), indexPrice: z.string(), time: z.number() });
const oiSchema = z.array(z.object({ sumOpenInterestValue: z.string(), timestamp: z.number() }));
const etfSchema = z.object({ code: z.literal("0"), data: z.array(z.object({ timestamp: z.number(), flow_usd: nullable })) });
const liquidationSchema = z.object({ code: z.literal("0"), data: z.array(z.object({
  time: z.number(), aggregated_long_liquidation_usd: nullable, aggregated_short_liquidation_usd: nullable,
})) });
const optionsSchema = z.object({ result: z.array(z.object({
  instrument_name: z.string(), open_interest: z.number().finite().nonnegative(), creation_timestamp: z.number(),
  mark_iv: nullable,
})) });

export async function futures(): Promise<Section> {
  const metrics = await Promise.all(coins.map(async (coin) => {
    const pair = `${coin}USDT`;
    const [fund, oi] = await Promise.all([
      request(`${binanceBase}/fapi/v1/premiumIndex?symbol=${pair}`, fundingSchema).catch(() => null),
      request(`${binanceBase}/futures/data/openInterestHist?symbol=${pair}&period=1h&limit=26`, oiSchema).catch(() => null),
    ]);
    const now = new Date().toISOString();
    const [latest, ...earlier] = (oi ?? []).sort((a, b) => b.timestamp - a.timestamp);
    const prior = latest && earlier.find((r) => r.timestamp === latest.timestamp - DAY);
    const fundSource = evidence("Binance USDⓈ-M", fundingDoc, timestamp(fund?.time), fund ? now : null, 30 * 60_000);
    const oiSource = evidence("Binance USDⓈ-M", oiDoc, timestamp(latest?.timestamp), oi ? now : null, 3_600_000 * 2);
    const fundRate = numeric(fund?.lastFundingRate);
    return [
      metric(`${coin}-funding`, `${pair} · آخر معدل تمويل منشور`, "%", fundRate === null ? null : fundRate * 100, fundSource),
      metric(`${coin}-basis`, `${pair} · فرق السعر المرجعي للعقد عن المؤشر`, "%", change(numeric(fund?.markPrice), numeric(fund?.indexPrice)), fundSource),
      metric(`${coin}-oi`, `${pair} · القيمة الاسمية للعقود المفتوحة`, "USDT", latest?.sumOpenInterestValue, oiSource),
      metric(`${coin}-oi-change`, `${pair} · تغير القيمة الاسمية للعقود المفتوحة في 24 ساعة`, "%", change(numeric(latest?.sumOpenInterestValue), numeric(prior?.sumOpenInterestValue)), oiSource),
    ];
  }));
  const observed = metrics.flat().filter((m) => m.key.endsWith("-funding") && m.value !== null && !m.evidence.stale);
  const assessment = observed.length ? observed.map((m) => {
    const coin = m.key.split("-")[0];
    return `${coin} · ${m.value! > 0 ? "التمويل موجب" : m.value! < 0 ? "التمويل سالب" : "التمويل صفري"}.`;
  }).join(" ") : "قراءات التمويل الحديثة غير متاحة.";
  return { key: "futures", title: "العقود الآجلة الدائمة", assessment, metrics: metrics.flat() };
}

export async function etfs(): Promise<Section> {
  const key = process.env.COINGLASS_API_KEY;
  const metrics = await Promise.all(coins.map(async (coin) => {
    const name = coin === "BTC" ? "bitcoin" : "ethereum";
    const link = `https://docs.coinglass.com/reference/${coin === "ETH" ? "ethereum-" : ""}etf-flows-history`;
    const data = key ? await request(`${cgBase}/etf/${name}/flow-history`, etfSchema, { headers: { "CG-API-KEY": key } }).catch(() => null) : null;
    const unique = new Map(data?.data.filter((r) => r.timestamp <= Date.now()).map((r) => [r.timestamp, r]));
    const sorted = [...unique.values()].sort((a, b) => b.timestamp - a.timestamp);
    const latest = sorted[0];
    const week = sorted.slice(0, 5);
    const total = week.length === 5 && week.every((r) => r.flow_usd !== null)
      ? week.reduce((sum, r) => sum + r.flow_usd!, 0) : null;
    const src = evidence("CoinGlass", link, timestamp(latest?.timestamp), data ? new Date().toISOString() : null, 6 * DAY);
    const note = key ? "التدفقات الصافية المعلنة. أحدث جلسة قابلة للمراجعة." : "يتطلب إعداد COINGLASS_API_KEY";
    return [
      metric(`${coin}-etf-day`, `${coin} · صافي التدفق في آخر جلسة متاحة`, "USD", latest?.flow_usd, src, note),
      metric(`${coin}-etf-five`, `${coin} · مجموع آخر 5 جلسات منشورة`, "USD", total, src, note),
    ];
  }));
  const flow = metrics.flat().filter((m) => m.key.endsWith("-five") && m.value !== null && !m.evidence.stale);
  const assessment = flow.length ? flow.map((m) => `${m.key.split("-")[0]} · ${m.value! > 0 ? "صافي دخول" : m.value! < 0 ? "صافي خروج" : "صافي التدفق صفري"} خلال الجلسات الخمس.`).join(" ")
    : "قراءات التدفقات الحديثة غير متاحة.";
  return { key: "etf", title: "صناديق ETF الفورية الأمريكية", assessment, metrics: metrics.flat() };
}

export async function liquidations(): Promise<Section> {
  const key = process.env.COINGLASS_API_KEY;
  const exchanges = "Binance,OKX,Bybit";
  const metrics = await Promise.all(coins.map(async (coin) => {
    const url = `${cgBase}/futures/liquidation/aggregated-history?exchange_list=${exchanges}&symbol=${coin}&interval=1d&limit=3`;
    const data = key ? await request(url, liquidationSchema, { headers: { "CG-API-KEY": key } }).catch(() => null) : null;
    const latest = data?.data.filter((r) => r.time + DAY <= Date.now()).sort((a, b) => b.time - a.time)[0];
    const src = evidence("CoinGlass", liquidationDoc, timestamp(latest?.time), data ? new Date().toISOString() : null, 3 * DAY);
    const note = !key ? "يتطلب إعداد COINGLASS_API_KEY" : "آخر يوم مكتمل بتوقيت UTC";
    return [
      metric(`${coin}-long-liquidation`, `${coin} · تصفيات الشراء`, "USD", latest?.aggregated_long_liquidation_usd, src, note),
      metric(`${coin}-short-liquidation`, `${coin} · تصفيات البيع`, "USD", latest?.aggregated_short_liquidation_usd, src, note),
    ];
  }));
  const signals = metrics.flatMap(([long, short]) => {
    if (long.value === null || short.value === null || long.evidence.stale) return [];
    return [`${long.key.split("-")[0]} · ${long.value > short.value ? "تصفيات الشراء أكبر" : long.value < short.value ? "تصفيات البيع أكبر" : "تعادل حجم تصفيات الشراء والبيع"}.`];
  });
  return { key: "liquidations", title: "التصفيات", assessment: [...signals, "التغطية تشمل Binance وOKX وBybit."].join(" "), metrics: metrics.flat() };
}

export async function options(): Promise<Section> {
  const metrics = await Promise.all(coins.map(async (coin) => {
    const url = `https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${coin}&kind=option`;
    const response = await request(url, optionsSchema).catch(() => null);
    const rows = response?.result.filter((r) => r.instrument_name.startsWith(`${coin}-`) && /-[PC]$/.test(r.instrument_name)) ?? [];
    let calls = 0, puts = 0, weight = 0, iv = 0, oldest = Infinity;
    for (const row of rows) {
      if (row.instrument_name.endsWith("-C")) calls += row.open_interest;
      else puts += row.open_interest;
      oldest = Math.min(row.creation_timestamp, oldest);
      if (row.mark_iv !== null && row.mark_iv > 0) {
        weight += row.open_interest;
        iv += row.mark_iv * row.open_interest;
      }
    }
    const source = evidence("Deribit", optionsDoc, timestamp(oldest), response ? new Date().toISOString() : null, 2 * 3_600_000);
    const hasRows = rows.length > 0;
    return [
      metric(`${coin}-option-oi`, `${coin} · العقود المفتوحة للخيارات`, coin, hasRows ? calls + puts : null, source),
      metric(`${coin}-put-call`, `${coin} · نسبة العقود المفتوحة للبيع إلى الشراء`, "نسبة", ratio(hasRows ? puts : null, calls), source),
      metric(`${coin}-iv`, `${coin} · التقلب الضمني المرجح بالعقود المفتوحة`, "%", ratio(iv, weight), source, "عبر آجال الاستحقاق المتاحة للعقود ذات قراءة تقلب موجبة"),
    ];
  }));
  const signals = metrics.flat().filter((m) => m.key.endsWith("-put-call") && m.value !== null && !m.evidence.stale).map((m) =>
    `${m.key.split("-")[0]} · ${m.value! > 1 ? "العقود المفتوحة للبيع أكثر" : m.value! < 1 ? "العقود المفتوحة للشراء أكثر" : "تساوى جانبا العقود المفتوحة"}.`);
  return { key: "options", title: "الخيارات", assessment: [...signals, "لقطة Deribit عبر آجال استحقاق متعددة."].join(" "), metrics: metrics.flat() };
}
