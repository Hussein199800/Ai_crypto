import { z } from "zod";
import { evidence } from "./observations";
import type { ShariaReview } from "./types";

export const shariaReviewsSchema = z.record(z.object({
  status: z.enum(["approved", "excluded"]),
  reviewer: z.string().trim().min(1).max(120),
  url: z.string().url().refine((url) => new URL(url).protocol === "https:"),
  reviewedAt: z.string().datetime({ offset: true }),
  validUntil: z.string().datetime({ offset: true }),
}));
export type ShariaReviews = z.infer<typeof shariaReviewsSchema>;

export function shariaStatus(id: string, reviews: ShariaReviews | null): ShariaReview {
  const review = reviews && Object.hasOwn(reviews, id) ? reviews[id] : null;
  if (!review) return { status: "unreviewed", evidence: null };
  const source = evidence(review.reviewer, review.url, review.reviewedAt, new Date().toISOString());
  if (source.stale || Date.parse(review.validUntil) <= Date.now()) {
    return { status: "unreviewed", evidence: { ...source, stale: true } };
  }
  return { status: review.status, evidence: source };
}
