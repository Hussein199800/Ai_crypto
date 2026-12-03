import { load } from "cheerio/slim";
import { z } from "zod";
import { DAY, evidence, request, timestamp } from "./observations";
import type { FeedStatus, Headline } from "./types";

const marketNewsFeeds = [
  ["CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/?outputType=xml"],
  ["Cointelegraph", "https://cointelegraph.com/rss"],
  ["Decrypt", "https://decrypt.co/feed"],
] as const;
const cmcDocs = "https://coinmarketcap.com/api/documentation/pro-api-reference/content/";
const xBase = "https://api.x.com/2";
const maxPublicBytes = 2_000_000;
const maxAge = 7 * DAY;

interface Feed {
  status: FeedStatus;
  items: Headline[];
}

function status(provider: string, url: string, state: FeedStatus["state"], fetchedAt: string | null = null, items: Headline[] = []): Feed {
  return { status: { evidence: evidence(provider, url, null, fetchedAt), state, count: items.length }, items };
}

function publicLink(value: string) {
  try {
    const link = new URL(value);
    return link.protocol === "https:" && !link.username && !link.password ? link.href : null;
  } catch {
    return null;
  }
}

function headline(provider: string, title: string, link: string, date: unknown, fetchedAt: string, limit = 220): Headline | null {
  const clean = Array.from(title.replace(/\s+/gu, " ").trim()).slice(0, limit).join("");
  const observed = timestamp(date);
  const url = publicLink(link);
  if (!clean || !url || !observed || Date.parse(observed) > Date.now() + 300_000 || Date.now() - Date.parse(observed) > maxAge) return null;
  return { title: clean, evidence: evidence(provider, url, observed, fetchedAt) };
}

async function publicText(url: string) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8_000), redirect: "follow", cache: "no-store" });
    if (!response.ok || !response.body) return null;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let result = "";
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return result + decoder.decode();
        bytes += value.byteLength;
        if (bytes > maxPublicBytes) return null;
        result += decoder.decode(value, { stream: true });
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  } catch {
    return null;
  }
}

async function rss(provider: string, url: string) {
  const body = await publicText(url);
  if (!body) return status(provider, url, "unavailable");
  const $ = load(body, { xml: true });
  if (!$("rss, feed").length) return status(provider, url, "unavailable");
  const fetchedAt = new Date().toISOString();
  const items = $("item, entry").slice(0, 30).toArray().flatMap((element) => {
    const item = $(element);
    const link = item.children("link").filter((_, node) => !$(node).attr("rel") || $(node).attr("rel") === "alternate").first();
    const result = headline(provider, item.children("title").text(), link.attr("href") || link.text().trim(),
      item.children("pubDate, published").first().text(), fetchedAt);
    return result ? [result] : [];
  });
  return status(provider, url, "available", fetchedAt, items);
}

const cmcSchema = z.object({ status: z.object({ error_code: z.literal(0) }), data: z.array(z.object({
  title: z.string(), source_name: z.string().nullish(), source_url: z.string(), released_at: z.string(),
})) });

async function coinMarketCapNews() {
  const key = process.env.COINMARKETCAP_API_KEY;
  if (!key) return status("CoinMarketCap", cmcDocs, "notConfigured");
  const response = await request("https://pro-api.coinmarketcap.com/v1/content/latest?limit=20", cmcSchema, {
    headers: { "X-CMC_PRO_API_KEY": key }, timeout: 8_000,
  }).catch(() => null);
  if (!response) return status("CoinMarketCap", cmcDocs, "unavailable");
  const fetchedAt = new Date().toISOString();
  const items = response.data.flatMap((item) => {
    const result = headline(item.source_name || "CoinMarketCap", item.title, item.source_url, item.released_at, fetchedAt);
    return result ? [result] : [];
  });
  return status("CoinMarketCap", cmcDocs, "available", fetchedAt, items);
}

function listHandles(raw: string, maxLength: number, minLength: number) {
  const valid = new RegExp(`^[A-Za-z0-9_]{${minLength},${maxLength}}$`);
  const result = new Map<string, string>();
  for (const handle of raw.split(",").map((part) => part.trim()).filter((handle) => valid.test(handle))) {
    result.set(handle.toLowerCase(), handle);
  }
  return [...result.values()].slice(0, 10);
}

async function telegram(handle: string) {
  const url = `https://t.me/${handle}`;
  const body = await publicText(`https://t.me/s/${handle}`);
  if (!body) return status(handle, url, "unavailable");
  const $ = load(body);
  const provider = $(".tgme_channel_info_header_title").first().text().trim() ||
    $('meta[property="og:title"]').attr("content")?.trim() || handle;
  const fetchedAt = new Date().toISOString();
  const messages = $(".tgme_widget_message[data-post]");
  if (!messages.length) return status(provider, url, "unavailable");
  const items = messages.toArray().flatMap((element) => {
    const post = $(element);
    const [username, id] = (post.attr("data-post") ?? "").split("/");
    if (username.toLowerCase() !== handle.toLowerCase() || !/^\d+$/.test(id ?? "")) return [];
    const content = post.find(".tgme_widget_message_text").first();
    content.find("script, style").remove();
    const result = headline(provider, content.text(), `${url}/${id}`, post.find("time[datetime]").first().attr("datetime"), fetchedAt, 180);
    return result ? [result] : [];
  }).sort((a, b) => b.evidence.observedAt!.localeCompare(a.evidence.observedAt!)).slice(0, 2);
  return status(provider, url, "available", fetchedAt, items);
}

const xUsers = z.object({ data: z.array(z.object({ id: z.string().regex(/^\d+$/), username: z.string(), name: z.string() })).optional() });
const xPosts = z.object({ data: z.array(z.object({ id: z.string().regex(/^\d+$/), text: z.string(), created_at: z.string() })).optional() });
const statementTopics = /crypto|bitcoin|stablecoin|ethereum|\bFed\b|interest rate|treasur|tariff|market|digital asset|defi|etf|coinbase|liquid|tokeniz|بيتكوين|كريبتو|عملات رقمية|السيولة|الفائدة|الأسواق/iu;

async function xStatements(): Promise<Feed[]> {
  const handles = listHandles(`WatcherGuru,realDonaldTrump,brian_armstrong,${process.env.MARKET_X_HANDLES ?? ""}`, 15, 1);
  const key = process.env.MARKET_X_BEARER_TOKEN;
  const fallback = (handle: string, state: FeedStatus["state"]) => status(`@${handle}`, `https://x.com/${handle}`, state);
  if (!key) return handles.map((handle) => fallback(handle, "notConfigured"));
  const headers = { Authorization: `Bearer ${key}` };
  const lookup = await request(`${xBase}/users/by?usernames=${encodeURIComponent(handles.join(","))}`, xUsers, { headers, timeout: 8_000 }).catch(() => null);
  return Promise.all(handles.map(async (handle) => {
    const user = lookup?.data?.find((row) => row.username.toLowerCase() === handle.toLowerCase());
    if (!user) return fallback(handle, "unavailable");
    const result = await request(`${xBase}/users/${user.id}/tweets?max_results=10&exclude=replies,retweets&tweet.fields=created_at`, xPosts, {
      headers, timeout: 8_000,
    }).catch(() => null);
    if (!result) return fallback(handle, "unavailable");
    const now = new Date().toISOString();
    const items = (result.data ?? []).flatMap((item) => {
      if (!statementTopics.test(item.text)) return [];
      const record = headline(`${user.name} (@${handle})`, item.text, `https://x.com/${handle}/status/${item.id}`, item.created_at, now, 180);
      return record ? [record] : [];
    }).slice(0, 2);
    return status(`@${handle}`, `https://x.com/${handle}`, "available", now, items);
  }));
}

export async function publishedNews() {
  const feeds = await Promise.all([...marketNewsFeeds.map(([name, url]) => rss(name, url)), coinMarketCapNews()]);
  return { items: feeds.flatMap((feed) => feed.items), sources: feeds.map((feed) => feed.status) };
}

export async function publicStatements() {
  const handles = listHandles(process.env.MARKET_TELEGRAM_CHANNELS ?? "", 32, 5);
  const [telegramFeeds, statements] = await Promise.all([Promise.all(handles.map(telegram)), xStatements()]);
  return [...telegramFeeds, ...statements];
}
