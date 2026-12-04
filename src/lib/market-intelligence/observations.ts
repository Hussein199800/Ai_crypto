import { z } from "zod";
import type { Evidence, Metric } from "./types";

export const DAY = 86_400_000;
export const positive = z.number().finite().positive();
export const nullable = z.number().finite().nullish().transform((v) => v ?? null);

export function timestamp(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time.toISOString() : null;
}

export function numeric(value: unknown): number | null {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function evidence(provider: string, url: string, observedAt: string | null = null, fetchedAt: string | null = null, maxAge = Infinity): Evidence {
  return {
    provider, url, observedAt, fetchedAt,
    stale: observedAt !== null && (Date.now() - Date.parse(observedAt) > maxAge || Date.parse(observedAt) > Date.now() + 300_000),
  };
}

export const unavailable = "لم يُرجع المصدر قراءة صالحة";

export function metric(key: string, label: string, unit: string, value: unknown, source: Evidence, note?: string, previous?: number): Metric {
  const n = numeric(value);
  return {
    key, label, unit, value: n, evidence: source,
    ...(Number.isFinite(previous) ? { previous } : {}),
    ...(note || n === null ? { note: note ?? unavailable } : {}),
  };
}

export function change(current: number | null | undefined, previous: number | null | undefined): number | null {
  return current != null && previous != null && previous > 0 ? 100 * (current / previous - 1) : null;
}

export function ratio(n: number | null | undefined, d: number | null | undefined): number | null {
  return n != null && n >= 0 && d != null && d > 0 ? n / d : null;
}

export class SourceHttpError extends Error {
  constructor(public readonly status: number, public readonly retryAfter: number | null) {
    super(`HTTP ${status}`);
  }
}

export async function request<T>(url: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, options: { headers?: Record<string, string>; timeout?: number } = {}) {
  const response = await fetch(url, {
    headers: { accept: "application/json", ...options.headers },
    signal: AbortSignal.timeout(options.timeout ?? 9_000),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) {
    const header = response.headers.get("retry-after");
    const at = header ? Date.parse(header) : NaN;
    const retryAfter = numeric(header) ?? (Number.isFinite(at) ? Math.max(0, (at - Date.now()) / 1000) : null);
    throw new SourceHttpError(response.status, retryAfter);
  }
  return schema.parse(await response.json());
}

export async function mapLimit<T, R>(items: readonly T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  }));
  return results;
}
