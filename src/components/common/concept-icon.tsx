import type { LucideIcon } from "lucide-react";
import { CONCEPT, type Concept } from "@/lib/concepts";
import { cn } from "@/lib/utils";

const BOX = { sm: "size-8 rounded-lg", md: "size-10 rounded-xl", lg: "size-12 rounded-2xl" } as const;
const ICON = { sm: "size-4", md: "size-5", lg: "size-6" } as const;

export function ConceptIcon({ icon: Icon, concept, size = "md", className }: { icon: LucideIcon; concept: Concept; size?: keyof typeof BOX; className?: string }) {
  const c = CONCEPT[concept];
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center border", BOX[size], c.soft, c.border, c.text, className)}>
      <Icon className={ICON[size]} />
    </span>
  );
}
