import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors", {
  variants: {
    variant: {
      default: "border-transparent bg-primary/15 text-primary",
      secondary: "border-transparent bg-secondary text-secondary-foreground",
      outline: "text-foreground",
      macro: "border-macro/40 bg-macro/10 text-macro",
      liquidity: "border-liquidity/40 bg-liquidity/10 text-liquidity",
      technical: "border-technical/40 bg-technical/10 text-technical",
      structure: "border-structure/40 bg-structure/10 text-structure",
      prediction: "border-prediction/40 bg-prediction/10 text-prediction",
      risk: "border-risk/40 bg-risk/10 text-risk",
      opportunity: "border-opportunity/40 bg-opportunity/10 text-opportunity",
      positive: "border-positive/40 bg-positive/10 text-positive",
      negative: "border-negative/40 bg-negative/10 text-negative",
      warning: "border-warning/40 bg-warning/10 text-warning",
      info: "border-info/40 bg-info/10 text-info",
      neutral: "border-border bg-muted text-muted-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
