import { z } from "zod";
import { isSupportedSymbol } from "@/config/assets";

export const tradeSchema = z.object({
  id: z.string().min(1).max(60),
  symbol: z.string().max(12).refine(isSupportedSymbol),
  side: z.enum(["buy", "sell"]),
  quantity: z.number().positive().max(1e15),
  /** السعر بالدولار للوحدة */
  price: z.number().nonnegative().max(1e12),
  /** الرسوم بالدولار */
  fee: z.number().nonnegative().max(1e12),
  /** اليوم بصيغة YYYY-MM-DD */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** وقت الإدخال، لترتيب صفقات اليوم الواحد */
  createdAt: z.number(),
});
export type Trade = z.infer<typeof tradeSchema>;

export interface Holding {
  symbol: string;
  quantity: number;
  /** تكلفة الكمية المتبقية بمتوسط التكلفة، شاملة رسوم الشراء */
  cost: number;
  averageCost: number;
  /** ربح أو خسارة ما بيع، بعد الرسوم */
  realized: number;
}

const inOrder = (a: Trade, b: Trade) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt;
/** فروق التقريب العشري (0.1 + 0.2) لا تُعد بيعًا لأكثر من المملوك */
const TOLERANCE = 1e-9;

export class OversoldError extends Error {
  constructor(
    public readonly symbol: string,
    public readonly available: number,
    public readonly date: string,
  ) {
    super(`oversold ${symbol}`);
  }
}

/** يبني المراكز من الصفقات بطريقة متوسط التكلفة. يرفض بيع ما لم يكن مملوكًا في تاريخه. */
export function buildHoldings(trades: Trade[]): Holding[] {
  const map = new Map<string, Holding>();
  for (const t of [...trades].sort(inOrder)) {
    const h = map.get(t.symbol) ?? { symbol: t.symbol, quantity: 0, cost: 0, averageCost: 0, realized: 0 };
    if (t.side === "buy") {
      h.quantity += t.quantity;
      h.cost += t.quantity * t.price + t.fee;
    } else {
      if (t.quantity > h.quantity * (1 + TOLERANCE)) throw new OversoldError(t.symbol, h.quantity, t.date);
      const closesAll = t.quantity >= h.quantity * (1 - TOLERANCE);
      const cost = closesAll ? h.cost : (h.cost * t.quantity) / h.quantity;
      h.realized += t.quantity * t.price - t.fee - cost;
      h.quantity = closesAll ? 0 : h.quantity - t.quantity;
      h.cost = closesAll ? 0 : h.cost - cost;
    }
    h.averageCost = h.quantity > 0 ? h.cost / h.quantity : 0;
    map.set(t.symbol, h);
  }
  return [...map.values()];
}

export interface Position extends Holding {
  price: number | null;
  value: number | null;
  profit: number | null;
  profitPct: number | null;
  /** الحصة من قيمة المراكز المسعّرة */
  share: number | null;
}

export interface PortfolioSummary {
  positions: Position[];
  /** تُحسب من المراكز المتاح سعرها فقط */
  value: number | null;
  cost: number;
  profit: number | null;
  profitPct: number | null;
  realized: number;
  change24h: number | null;
  /** مراكز لا يتوفر سعرها، وهي خارج القيمة والربح */
  unpriced: string[];
}

export function valuePortfolio(trades: Trade[], quotes: Map<string, { price: number | null; change24h: number | null }>): PortfolioSummary {
  const holdings = buildHoldings(trades);
  const open = holdings.filter((h) => h.quantity > 0);
  const priced = open.flatMap((h) => {
    const price = quotes.get(h.symbol)?.price;
    return price == null ? [] : [{ h, price, value: h.quantity * price }];
  });
  const value = priced.reduce((s, p) => s + p.value, 0);
  const cost = priced.reduce((s, p) => s + p.h.cost, 0);
  const known = new Map(priced.map((p) => [p.h.symbol, p]));
  const positions = open
    .map((h): Position => {
      const p = known.get(h.symbol);
      if (!p) return { ...h, price: null, value: null, profit: null, profitPct: null, share: null };
      const profit = p.value - h.cost;
      return { ...h, price: p.price, value: p.value, profit, profitPct: h.cost > 0 ? (profit / h.cost) * 100 : null, share: value > 0 ? (p.value / value) * 100 : null };
    })
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  let previous = 0;
  let complete = priced.length > 0;
  for (const p of priced) {
    const change = quotes.get(p.h.symbol)?.change24h;
    if (change == null || change <= -100) complete = false;
    else previous += p.value / (1 + change / 100);
  }
  return {
    positions,
    value: priced.length ? value : null,
    cost,
    profit: priced.length ? value - cost : null,
    profitPct: priced.length && cost > 0 ? ((value - cost) / cost) * 100 : null,
    realized: holdings.reduce((s, h) => s + h.realized, 0),
    change24h: complete && previous > 0 ? (value / previous - 1) * 100 : null,
    unpriced: positions.filter((p) => p.price == null).map((p) => p.symbol),
  };
}
