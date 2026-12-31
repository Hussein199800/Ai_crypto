import { readLocal, writeLocal } from "@/lib/client/local-data";
import { tradeSchema, type Trade } from "./ledger";

export const PORTFOLIO_KEY = "cryptoscope:portfolio:v1";

export function readTrades(): Trade[] {
  const raw = readLocal(PORTFOLIO_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((row) => {
    const parsed = tradeSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

export const writeTrades = (trades: Trade[]) => writeLocal(PORTFOLIO_KEY, trades);
