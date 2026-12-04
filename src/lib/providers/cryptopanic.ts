import { getEnv } from "@/lib/env";
import type { MarketNews } from "@/types/market";
import { NotSupportedError, ProviderError } from "./errors";
import { fetchJson } from "./http";

const NAME = "CryptoPanic";

interface NewsPost {
  id: number;
  title?: string;
  url?: string;
  original_url?: string;
  published_at?: string;
  source?: { title?: string };
  votes?: { positive?: number; negative?: number };
}

function httpsLink(url: string | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

/** مزود أخبار اختياري — يعمل فقط مع CRYPTOPANIC_API_KEY */
export class CryptoPanicClient {
  readonly name = NAME;

  get enabled() {
    return Boolean(getEnv().CRYPTOPANIC_API_KEY);
  }

  async news(): Promise<MarketNews[]> {
    const { CRYPTOPANIC_API_KEY: key, CRYPTOPANIC_API_PLAN: plan } = getEnv();
    if (!key) throw new NotSupportedError(NAME, "لا يوجد مفتاح API");
    const params = new URLSearchParams({ auth_token: key, public: "true", kind: "news" });
    const fetchPlan = (api: string) => fetchJson<{ results?: NewsPost[] }>(
      `https://cryptopanic.com/api/${api}/posts/?${params}`, { provider: NAME, retries: 1 },
    );
    const res = await fetchPlan(plan === "legacy" ? "v1" : `${plan ?? "developer"}/v2`).catch((error: unknown) => {
      if (!plan && error instanceof ProviderError && [401, 403, 404].includes(error.status ?? 0)) return fetchPlan("v1");
      throw error;
    });
    if (!Array.isArray(res.results)) return [];
    return res.results.slice(0, 20).flatMap((r) => {
      const url = httpsLink(r.original_url) ?? httpsLink(r.url);
      if (!url || !r.title?.trim() || !r.published_at || !Number.isFinite(Date.parse(r.published_at))) return [];
      const pos = r.votes?.positive;
      const neg = r.votes?.negative;
      const hasVotes = typeof pos === "number" && typeof neg === "number" && pos >= 0 && neg >= 0 && pos + neg > 0;
      return [{
        id: String(r.id), title: r.title, url, source: r.source?.title ?? NAME,
        publishedAt: r.published_at,
        sentiment: hasVotes ? pos > neg + 2 ? "positive" : neg > pos + 2 ? "negative" : "neutral" : undefined,
      } satisfies MarketNews];
    });
  }
}
