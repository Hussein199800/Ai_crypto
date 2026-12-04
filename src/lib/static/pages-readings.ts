import { DAY } from "../market-intelligence/observations";
import type { FeedStatus, Headline, Section } from "../market-intelligence/types";

interface Snapshot {
  generated: number;
  sections: Section[];
  news: { items: Headline[]; sources: FeedStatus[] };
}

export async function pagesReadings(): Promise<Snapshot | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/data/readings.json`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data: Snapshot = await res.json();
    const age = Date.now() - data.generated;
    if (!(age >= -300000 && age <= 36 * 3600000) || !Array.isArray(data.sections)) return null;
    for (const s of data.sections) {
      for (const m of s.metrics) {
        const days = s.key === "macro" ? ({ CPIAUCSL: 65, M2SL: 65, WALCL: 12, WTREGEN: 12, DTWEXBGS: 12 }[m.key] ?? 5)
          : s.key === "etf" ? 6 : 3;
        const observed = Date.parse(m.evidence.observedAt ?? "");
        if (!(observed >= Date.now() - days * DAY && observed <= Date.now() + 300000)) {
          if (m.value !== null && !m.evidence.stale) s.assessment = "تفاوتت تواريخ القراءات. راجع تاريخ كل مؤشر قبل المقارنة.";
          m.evidence.stale = true;
        }
      }
    }
    data.news.items = data.news.items.filter(h => Date.parse(h.evidence.observedAt ?? "") >= Date.now() - 7 * DAY);
    return data;
  } catch { return null; }
}
