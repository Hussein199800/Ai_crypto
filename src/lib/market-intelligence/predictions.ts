import { z } from "zod";
import { DAY, evidence, metric, numeric, request, timestamp } from "./observations";
import type { PredictionQuote, Section } from "./types";

const polymarketDocs = "https://docs.polymarket.com/api-reference/events/list-events";
const kalshiBase = "https://external-api.kalshi.com/trade-api/v2/markets";
const kalshiDocs = "https://docs.kalshi.com/api-reference/market/get-markets";
const twoHours = 2 * 60 * 60_000;
const maxSpread = 0.15;
const monetaryWindow = 60 * DAY;
const topics = ["crypto", "fed"] as const;
type Topic = (typeof topics)[number];
const validSlug = /^[a-z0-9][a-z0-9-]+$/;
const validTicker = /^[A-Z0-9][A-Z0-9.-]+$/;

const polyEvent = z.object({ slug: z.string().regex(validSlug), markets: z.array(z.unknown()) });
const polyMarket = z.object({
  slug: z.string().regex(validSlug), question: z.string().trim().min(1), active: z.literal(true), closed: z.literal(false),
  endDate: z.string(), outcomes: z.string(), bestBid: z.unknown(), bestAsk: z.unknown(),
  liquidityNum: z.unknown(), volume24hr: z.unknown(),
});

const kalshiMarket = z.object({
  ticker: z.string().regex(validTicker), event_ticker: z.string().regex(validTicker),
  market_type: z.literal("binary"), status: z.enum(["active", "open"]), title: z.string().trim().min(1),
  yes_sub_title: z.string().trim().min(1), close_time: z.string(),
  yes_bid_dollars: z.unknown(), yes_ask_dollars: z.unknown(),
  volume_24h_fp: z.unknown(), liquidity_dollars: z.unknown(),
});

type Candidate = {
  id: string;
  group: string;
  title: string;
  url: string;
  quote: PredictionQuote;
  fetchedAt: string;
  topic: Topic;
};

function orderQuote(bidRaw: unknown, askRaw: unknown, endRaw: string, volumeRaw: unknown, volumeUnit: PredictionQuote["volumeUnit"], liquidityRaw: unknown): PredictionQuote | null {
  const bid = numeric(bidRaw);
  const ask = numeric(askRaw);
  const volume = numeric(volumeRaw);
  const liquidity = numeric(liquidityRaw);
  const closesAt = timestamp(endRaw);
  if (!closesAt || Date.parse(closesAt) - Date.now() < twoHours || bid === null || ask === null ||
      bid <= 0 || ask >= 1 || ask < bid || ask - bid > maxSpread || volume === null || volume <= 0) return null;
  return { yesBidPct: bid * 100, yesAskPct: ask * 100, closesAt,
    volume24h: volume, volumeUnit, liquidityUsd: liquidity !== null && liquidity >= 0 ? liquidity : null };
}

function topPerEvent(candidates: Candidate[]) {
  const seen = new Set<string>();
  return topics.flatMap((topic) => {
    const rows = candidates.filter((candidate) => candidate.topic === topic)
      .sort((a, b) => b.quote.volume24h - a.quote.volume24h || a.id.localeCompare(b.id));
    const selected: Candidate[] = [];
    for (const candidate of rows) {
      if (seen.has(candidate.group)) continue;
      seen.add(candidate.group);
      selected.push(candidate);
      if (selected.length === (topic === "fed" ? 2 : 3)) break;
    }
    return selected;
  });
}

function section(platform: "Polymarket" | "Kalshi", docs: string, candidates: Candidate[], fetchedAt: string | null, partial = false): Section {
  const source = evidence(platform, docs, null, fetchedAt);
  const latest = topPerEvent(candidates);
  const status = !fetchedAt ? "تعذّر جلب بيانات المنصة."
    : !latest.length ? "لم تتوفر عقود تستوفي شروط العرض في العينة المستلمة." : "سعر «نعم» هو وسط أفضل طلب شراء وأفضل عرض بيع. تُقرأ العينة في سياق العقد والسيولة، خارج تقييم الفرص.";
  const scope = platform === "Polymarket" ? "عينة من أحداث العملات وقرارات الفائدة الفيدرالية."
    : "عينة من سلاسل أسعار بيتكوين وإيثيريوم وقرارات الفائدة الفيدرالية.";
  return {
    key: platform.toLowerCase(), title: `أسواق التنبؤ · ${platform}`,
    assessment: `${scope} ${status}${partial ? " تعذّر جلب بعض السلاسل." : ""}`,
    metrics: latest.length ? latest.map(({ id, title, url, quote, fetchedAt, topic }) => ({
      ...metric(`prediction-${platform.toLowerCase()}-${id}`, title, "%", (quote.yesBidPct + quote.yesAskPct) / 2, { ...source, url, fetchedAt }, topic === "fed" ? "عقد فائدة فدرالية. يُقرأ وفق السؤال والتاريخ المحددين." : undefined),
      prediction: quote,
    })) : [metric(`prediction-${platform.toLowerCase()}-${fetchedAt ? "no-eligible" : "unavailable"}`, "سعر «نعم» لعقد مؤهل", "%", null, source)],
  };
}

function yesNo(outcomes: string) {
  try {
    const labels: unknown = JSON.parse(outcomes);
    return Array.isArray(labels) && labels.length === 2 && labels[0] === "Yes" && labels[1] === "No";
  } catch {
    return false;
  }
}

async function polymarket() {
  const tags = { crypto: "crypto", fed: "fed-rates" };
  const batches = await Promise.all(topics.map(async (topic) => {
    const url = `https://gamma-api.polymarket.com/events?active=true&closed=false&tag_slug=${tags[topic]}&order=volume24hr&ascending=false&limit=20`;
    const rows = await request(url, z.array(z.unknown())).catch(() => null);
    return rows ? { rows, topic, fetchedAt: new Date().toISOString() } : null;
  }));
  const candidates: Candidate[] = [];
  for (const batch of batches) {
    if (!batch) continue;
    for (const item of batch.rows) {
      const event = polyEvent.safeParse(item);
      if (!event.success) continue;
      for (const row of event.data.markets) {
        const parsed = polyMarket.safeParse(row);
        if (!parsed.success || !yesNo(parsed.data.outcomes)) continue;
        const m = parsed.data;
        const quote = orderQuote(m.bestBid, m.bestAsk, m.endDate, m.volume24hr, "USD", m.liquidityNum);
        if (!quote || (quote.liquidityUsd ?? 0) < 1_000 || (batch.topic === "fed" && Date.parse(quote.closesAt) - Date.now() > monetaryWindow)) continue;
        candidates.push({ id: m.slug, group: event.data.slug, title: m.question,
          url: `https://polymarket.com/event/${event.data.slug}`, quote, fetchedAt: batch.fetchedAt, topic: batch.topic });
      }
    }
  }
  const stamps = batches.flatMap((batch) => batch ? [batch.fetchedAt] : []).sort();
  return section("Polymarket", polymarketDocs, candidates, stamps.at(0) ?? null, stamps.length > 0 && stamps.length < topics.length);
}

async function kalshi() {
  const response = z.object({ markets: z.array(z.unknown()) });
  const series = { KXBTCD: "crypto", KXBTCABOVEBY: "crypto", KXETHD: "crypto", KXFEDDECISION: "fed" } as const;
  const batches = await Promise.all(Object.entries(series).map(async ([seriesTicker, topic]) => {
    const limit = topic === "fed" ? `&max_close_ts=${Math.floor((Date.now() + monetaryWindow) / 1000)}` : "";
    const rows = await request(`${kalshiBase}?status=open&series_ticker=${seriesTicker}&limit=100${limit}`, response).catch(() => null);
    return rows ? { rows: rows.markets, topic, fetchedAt: new Date().toISOString() } : null;
  }));
  const candidates: Candidate[] = [];
  for (const batch of batches) {
    if (!batch) continue;
    for (const row of batch.rows) {
      const parsed = kalshiMarket.safeParse(row);
      if (!parsed.success) continue;
      const m = parsed.data;
      const quote = orderQuote(m.yes_bid_dollars, m.yes_ask_dollars, m.close_time, m.volume_24h_fp, "عقد", m.liquidity_dollars);
      if (!quote || (batch.topic === "fed" && Date.parse(quote.closesAt) - Date.now() > monetaryWindow)) continue;
      candidates.push({ id: m.ticker, group: m.event_ticker, title: `${m.title} · ${m.yes_sub_title}`,
        url: `${kalshiBase}/${encodeURIComponent(m.ticker)}`, quote, fetchedAt: batch.fetchedAt, topic: batch.topic });
    }
  }
  const stamps = batches.flatMap((batch) => batch ? [batch.fetchedAt] : []).sort();
  return section("Kalshi", kalshiDocs, candidates, stamps.at(0) ?? null, stamps.length > 0 && stamps.length < batches.length);
}

export const PREDICTION_NOTE = "الأسعار تخص عقوداً محددة وتوقيتات مختلفة. الفارق والسيولة يساعدان على قراءة جودة التسعير. هذه القراءات إشارة سياقية خارج تقييم الفرص من 300.";

export async function predictionMarkets() {
  return Promise.all([polymarket(), kalshi()]);
}
