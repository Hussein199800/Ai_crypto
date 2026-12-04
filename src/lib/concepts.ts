export type Concept =
  | "macro" | "liquidity" | "technical" | "structure"
  | "prediction" | "risk" | "opportunity" | "positive" | "negative";

export const CONCEPT: Record<Concept, { label: string; text: string; soft: string; border: string; bar: string }> = {
  macro:       { label: "الماكرو",            text: "text-macro",       soft: "bg-macro/10 dark:bg-macro/15",             border: "border-macro/30",       bar: "border-s-macro" },
  liquidity:   { label: "السيولة",            text: "text-liquidity",   soft: "bg-liquidity/10 dark:bg-liquidity/15",     border: "border-liquidity/30",   bar: "border-s-liquidity" },
  technical:   { label: "التحليل الفني",      text: "text-technical",   soft: "bg-technical/10 dark:bg-technical/15",     border: "border-technical/30",   bar: "border-s-technical" },
  structure:   { label: "بنية السوق",         text: "text-structure",   soft: "bg-structure/10 dark:bg-structure/15",     border: "border-structure/30",   bar: "border-s-structure" },
  prediction:  { label: "التوقعات والمشاعر",  text: "text-prediction",  soft: "bg-prediction/10 dark:bg-prediction/15",   border: "border-prediction/30",  bar: "border-s-prediction" },
  risk:        { label: "المخاطر",            text: "text-risk",        soft: "bg-risk/10 dark:bg-risk/15",               border: "border-risk/30",        bar: "border-s-risk" },
  opportunity: { label: "الفرص والزخم",       text: "text-opportunity", soft: "bg-opportunity/10 dark:bg-opportunity/15", border: "border-opportunity/30", bar: "border-s-opportunity" },
  positive:    { label: "صعود",               text: "text-positive",    soft: "bg-positive/10 dark:bg-positive/15",       border: "border-positive/30",    bar: "border-s-positive" },
  negative:    { label: "هبوط",               text: "text-negative",    soft: "bg-negative/10 dark:bg-negative/15",       border: "border-negative/30",    bar: "border-s-negative" },
};
