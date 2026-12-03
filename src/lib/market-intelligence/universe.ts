import { z } from "zod";
import { DAY, evidence, nullable, request, SourceHttpError, timestamp } from "./observations";
import type { AssetIdentity, Evidence } from "./types";
import { getEnv } from "@/lib/env";

const docs = "https://docs.coingecko.com/reference/coins-markets";
const pageSize = 250;
const maximumPages = 100;
const ttl = 15 * 60_000;
const row = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  name: z.string().min(1),
  current_price: nullable,
  market_cap: nullable,
  fully_diluted_valuation: nullable,
  total_volume: nullable,
  high_24h: nullable,
  low_24h: nullable,
  ath: nullable,
  atl: nullable,
  circulating_supply: nullable,
  max_supply: nullable,
  last_updated: z.string().nullish(),
  price_change_percentage_1h_in_currency: nullable,
  price_change_percentage_24h_in_currency: nullable,
  price_change_percentage_7d_in_currency: nullable,
  price_change_percentage_14d_in_currency: nullable,
  price_change_percentage_30d_in_currency: nullable,
  price_change_percentage_200d_in_currency: nullable,
  price_change_percentage_1y_in_currency: nullable,
});
type MarketRow = z.output<typeof row>;

export interface Listing extends AssetIdentity {
  market: MarketRow;
  evidence: Evidence;
}

export interface Universe {
  assets: Listing[];
  complete: boolean;
  pages: number;
  evidence: Evidence;
  note?: string;
}

export function cgConnection() {
  const { COINGECKO_API_KEY: key, COINGECKO_API_PLAN: plan } = getEnv();
  const pro = plan === "pro";
  return {
    base: pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3",
    headers: key ? { [pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key } as Record<string, string> : {},
    interval: pro && key ? 350 : 2_100,
  };
}

let queue = Promise.resolve();
let lastRequest = 0;

export async function cgRequest<T>(path: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>): Promise<T> {
  const { base, headers, interval } = cgConnection();
  const attempt = async () => {
    const slot = queue.then(async () => {
      const delay = interval - (Date.now() - lastRequest);
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      lastRequest = Date.now();
    });
    queue = slot.catch(() => undefined);
    await slot;
    return request(`${base}${path}`, schema, { headers });
  };
  try {
    return await attempt();
  } catch (error) {
    if (!(error instanceof SourceHttpError) || (error.status !== 429 && error.status < 500)) throw error;
    const pause = error.retryAfter ?? (error.status === 429 ? 5 : 2);
    if (pause > 15) throw error;
    await new Promise((resolve) => setTimeout(resolve, Math.max(1, pause) * 1000));
    return attempt();
  }
}

function listing(market: MarketRow, fetchedAt: string): Listing {
  return {
    id: market.id, symbol: market.symbol.toUpperCase(), name: market.name,
    market,
    evidence: evidence("CoinGecko", docs, timestamp(market.last_updated), fetchedAt, DAY / 24),
  };
}

const marketQuery = "vs_currency=usd&price_change_percentage=1h,24h,7d,14d,30d,200d,1y&sparkline=false";
let cached: Universe | null = null;
let inFlight: Promise<Universe> | null = null;

async function fetchUniverse(pageLimit: number): Promise<Universe> {
  const started = Date.now();
  const unique = new Map<string, Listing>();
  let pages = 0;
  let complete = false;
  let note: string | undefined;
  for (let page = 1; page <= pageLimit && Date.now() - started < 250_000; page++) {
    const records = await cgRequest(
      `/coins/markets?${marketQuery}&order=market_cap_desc&per_page=${pageSize}&page=${page}`,
      z.array(row),
    ).catch((error: unknown) => {
      note = error instanceof SourceHttpError
        ? `استجاب مزود صفحات السوق بالحالة HTTP ${error.status} عند الصفحة ${page}.`
        : `تعذّر التحقق من استجابة صفحة السوق ${page}.`;
      return null;
    });
    if (!records) break;
    pages++;
    const fetchedAt = new Date().toISOString();
    for (const item of records) {
      if (!unique.has(item.id)) unique.set(item.id, listing(item, fetchedAt));
    }
    if (records.length < pageSize) {
      complete = true;
      break;
    }
  }
  return {
    assets: [...unique.values()], complete, pages,
    ...(!complete ? { note: note ?? "بلغ المسح الحد الزمني أو الحد الأقصى للصفحات." } : {}),
    evidence: evidence("CoinGecko", docs, null, pages ? new Date().toISOString() : null),
  };
}

export function marketUniverse(pageLimit = maximumPages): Promise<Universe> {
  const gathered = cached?.evidence.fetchedAt;
  if (cached?.complete && gathered && Date.now() - Date.parse(gathered) < ttl) return Promise.resolve(cached);
  if (inFlight) return inFlight;
  inFlight = fetchUniverse(pageLimit).then((universe) => {
    if (universe.complete) cached = universe;
    return universe;
  }).finally(() => { inFlight = null; });
  return inFlight;
}

const searchResponse = z.object({ coins: z.array(z.object({ id: z.string(), symbol: z.string(), name: z.string() })) });

export async function resolveAsset(query: string) {
  const search = await cgRequest(`/search?query=${encodeURIComponent(query)}`, searchResponse);
  const exact = search.coins.find((coin) => coin.id === query.toLowerCase());
  const matches = exact ? [exact] : search.coins.filter((coin) => coin.symbol.toUpperCase() === query.toUpperCase());
  if (matches.length !== 1) return { asset: null, matches };
  const m = matches[0];
  const [market] = await cgRequest(`/coins/markets?${marketQuery}&ids=${encodeURIComponent(m.id)}`, z.array(row));
  return { asset: market ? listing(market, new Date().toISOString()) : null, matches };
}

export async function excludedCategories() {
  const categories = ["stablecoins", "leveraged-token"];
  const all = await Promise.all(categories.map(async (category) => {
    const ids: string[] = [];
    for (let page = 1; page <= 5; page++) {
      const records = await cgRequest(
        `/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=${pageSize}&page=${page}`,
        z.array(z.object({ id: z.string() })),
      ).catch(() => null);
      if (!records) break;
      ids.push(...records.map((record) => record.id));
      if (records.length < pageSize) return { complete: true, ids };
    }
    return { complete: false, ids };
  }));
  return {
    ids: new Set(all.flatMap((r) => r.ids)),
    complete: all.every((r) => r.complete),
  };
}
