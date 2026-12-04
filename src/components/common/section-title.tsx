import { ConceptIcon } from "@/components/common/concept-icon";
import type { Concept } from "@/lib/concepts";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionTitle({ title, subtitle, icon: Icon, action, className, id, concept = "macro" }: { title: string; subtitle?: string; icon?: LucideIcon; action?: React.ReactNode; className?: string; concept?: Concept; id?: string }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-end justify-between gap-2", className)}>
      <div>
        <h2 id={id} className="flex items-center gap-2 text-lg font-bold">
          {Icon && (
            <ConceptIcon icon={Icon} concept={concept} size="sm" />
          )}
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
