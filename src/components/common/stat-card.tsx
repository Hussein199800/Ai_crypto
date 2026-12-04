import { ConceptIcon } from "@/components/common/concept-icon";
import { CONCEPT, type Concept } from "@/lib/concepts";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ChangeBadge } from "./change-badge";

interface StatCardProps {
  concept?: Concept;
  label: string;
  value: string;
  change?: number | null;
  changeUnit?: "%" | "pts";
  changeLabel?: string;
  hint?: string;
  updatedAt?: string;
  tone?: "positive" | "negative" | "warning" | "info" | "neutral";
  href?: string;
  icon?: LucideIcon;
  className?: string;
}



const TONE_TEXT = {
  positive: "text-positive",
  negative: "text-negative",
  warning: "text-warning",
  info: "text-info",
  neutral: "text-foreground",
};

export function StatCard({ label, value, change, changeUnit, changeLabel, hint, updatedAt, tone = "neutral", href, icon: Icon, concept = "macro", className }: StatCardProps) {
  const body = (
    <Card className={cn("flex h-full flex-col gap-2 p-4 transition-colors", CONCEPT[concept].border, href && "hover:-translate-y-0.5 hover:shadow-md", className)}>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          {Icon && <ConceptIcon icon={Icon} concept={concept} />}
          {label}
        </span>
        {href && <ChevronLeft className="h-4 w-4 opacity-60" aria-hidden />}
      </div>
      <div className={cn("num text-2xl font-semibold sm:text-3xl", TONE_TEXT[tone])}>{value}</div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        {change !== undefined ? <ChangeBadge value={change} label={changeLabel} unit={changeUnit} /> : <span />}
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      {updatedAt && <div className="text-xs text-muted-foreground">{updatedAt}</div>}
    </Card>
  );
  return href ? (
    <Link href={href} prefetch={false} className="block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${label}: ${value} — عرض التفاصيل`}>
      {body}
    </Link>
  ) : (
    body
  );
}
