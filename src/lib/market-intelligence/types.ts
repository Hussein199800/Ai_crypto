export const REPORT_KINDS = ["market", "asset", "liquidity", "opportunities", "predictions"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_LABELS: Record<ReportKind, string> = {
  market: "تحليل السوق",
  asset: "تحليل عملة",
  liquidity: "تحليل السيولة",
  opportunities: "أفضل الفرص",
  predictions: "أسواق التنبؤ",
};

export interface Evidence {
  provider: string;
  url: string;
  fetchedAt: string | null;
  observedAt: string | null;
  stale?: boolean;
}

export interface PredictionQuote {
  closesAt: string;
  yesBidPct: number;
  yesAskPct: number;
  volume24h: number;
  volumeUnit: "USD" | "عقد";
  liquidityUsd: number | null;
}

export interface Metric {
  key: string;
  label: string;
  unit: string;
  value: number | null;
  previous?: number;
  evidence: Evidence;
  note?: string;
  prediction?: PredictionQuote;
  inputs?: Evidence[];
}

export interface Section {
  key: string;
  title: string;
  assessment: string;
  metrics: Metric[];
}

export interface Criterion {
  id: string;
  label: string;
  rule: string;
  value: number | null;
  points: number | null;
  evidence: Evidence;
  inputs?: Evidence[];
}

export interface AssetIdentity {
  id: string;
  symbol: string;
  name: string;
}

export interface ShariaReview {
  status: "approved" | "excluded" | "unreviewed";
  evidence: Evidence | null;
}

export interface Opportunity extends AssetIdentity {
  criteria: Criterion[];
  score: number;
  assessed: number;
  price: number | null;
  quote: "USD" | "USDT";
  priceEvidence: Evidence;
  sharia: ShariaReview;
  risk: string;
  verdict: string;
  entry: { low: number; high: number } | null;
  invalidation: number | null;
  invalidationDistancePct: number | null;
  targets: number[];
  rewardRisk: number | null;
  levelsEvidence: Evidence;
  scenarios: string[];
}

export interface Coverage {
  provider: Evidence;
  complete: boolean;
  pages: number;
  listed: number;
  eligible: number;
  shortlisted: number;
  assessed: number;
  note: string;
}

export interface Headline {
  title: string;
  sentiment?: "positive" | "negative" | "neutral";
  evidence: Evidence;
}

export interface FeedStatus {
  evidence: Evidence;
  state: "available" | "unavailable" | "notConfigured";
  count: number;
}

export interface PublicCommentary {
  items: Headline[];
  sources: FeedStatus[];
}

export interface Synthesis {
  provider: "Gemini" | "OpenAI";
  model: string;
  state: "available" | "unavailable";
  hypotheses: { interpretation: string; check: string; sources: Evidence[] }[];
}

export interface ReportBrief {
  quality: "محدودة" | "متوسطة" | "جيدة";
  basis: string;
  risks: string[];
  nextStep: string;
}

export interface MarketReport {
  version: 1;
  scope?: "browser";
  createdAt: string;
  kind: ReportKind;
  query: string | null;
  shariaOnly: boolean;
  verdict: string;
  brief?: ReportBrief;
  sections: Section[];
  news: Headline[];
  newsStatus: string;
  newsEvidence: Evidence;
  newsSources?: FeedStatus[];
  commentary?: PublicCommentary;
  synthesis?: Synthesis;
  coverage: Coverage | null;
  assets: Opportunity[];
}

export interface ArchiveItem {
  id: string;
  createdAt: string;
  kind: ReportKind;
  query: string | null;
  shariaOnly: boolean;
  verdict: string;
  origin: string;
}
