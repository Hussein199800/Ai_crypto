import { z } from "zod";
import { DAY, evidence, mapLimit, metric, request, timestamp } from "./observations";
import type { Section } from "./types";

const api = "https://mempool.space/api";
const docs = "https://mempool.space/docs/api/rest";
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const block = z.object({ id: hash, timestamp: z.number().int().positive() });
const transaction = z.object({
  txid: hash,
  status: z.object({ confirmed: z.literal(true), block_time: z.number().int().positive() }),
  vin: z.array(z.object({ txid: hash, is_coinbase: z.boolean(), prevout: z.object({ value: z.number().int().nonnegative() }).nullable() })),
});
const funding = z.object({ status: transaction.shape.status });
const unit = 100_000_000;
const minValue = 10 * unit;
const minAge = 365 * DAY;
const scope = "رصد محدود لأول 25 معاملة من أحدث كتلتين، مع التحقق من معاملات تمويل أكبر ثمانية مدخلات من 10 BTC فأكثر. حركة المدخل القديم لا تكشف هوية المالك أو وجهة البيع.";

export async function oldBitcoinActivity(): Promise<Section> {
  const blocks = await request(`${api}/blocks`, z.array(block), { timeout: 6_000 }).catch(() => null);
  const recent = (blocks ?? []).slice(0, 2).filter((b) => Date.now() - b.timestamp * 1000 < DAY / 6 && b.timestamp * 1000 <= Date.now() + 300_000);
  const pages = await Promise.all(recent.map((b) => request(`${api}/block/${b.id}/txs/0`, z.array(transaction), { timeout: 6_000 }).catch(() => null)));
  const candidates = pages.flatMap((page) => page ?? []).flatMap((tx) =>
    tx.vin.flatMap((input, i) => !input.is_coinbase && input.prevout && input.prevout.value >= minValue
      ? [{ tx, previous: input.txid, value: input.prevout.value, position: i }] : []))
    .sort((a, b) => b.value - a.value).slice(0, 8);
  const rows = new Map<string, Promise<z.output<typeof funding> | null>>();
  const traced = await mapLimit(candidates, 4, async (input) => {
    const pending = rows.get(input.previous) ?? request(`${api}/tx/${input.previous}`, funding, { timeout: 6_000 }).catch(() => null);
    rows.set(input.previous, pending);
    const previous = await pending;
    const age = previous ? (input.tx.status.block_time - previous.status.block_time) * 1000 : null;
    return { ...input, funded: previous, age };
  });

  const base = evidence("mempool.space", docs, recent.length > 0 ? timestamp(recent[0].timestamp * 1000) : null,
    pages.some(Boolean) ? new Date().toISOString() : null);
  const incomplete = pages.length < 2 || pages.some((page) => !page) || traced.some((row) => row.funded === null);
  const matches = traced.filter((row) => row.age !== null && row.age >= minAge);
  const assessment = !base.fetchedAt ? "تعذر الحصول على عينة حديثة من الكتل."
    : matches.length ? `رُصد ${matches.length} مدخل قديم في العينة المفحوصة.`
      : "لم يظهر مدخل بعمر سنة فأكثر في العينة المفحوصة.";
  return {
    key: "bitcoin-activity", title: "حركة وحدات بيتكوين قديمة",
    assessment: `${assessment}${incomplete && base.fetchedAt ? " بعض القراءات تعذّر التحقق منها." : ""} ${scope}`,
    metrics: matches.length ? matches.map((row) => {
      const confirmed = timestamp(row.tx.status.block_time * 1000);
      return {
        ...metric(`btc-old-${row.tx.txid}-${row.position}`, "قيمة مدخل بيتكوين قديم أُنفق", "BTC", row.value / unit,
          { ...base, url: `https://mempool.space/tx/${row.tx.txid}`, observedAt: confirmed },
          `العمر بين تأكيدي التمويل والإنفاق ${Math.floor(row.age! / DAY)} يوماً.`),
        inputs: [{ ...base, url: `https://mempool.space/tx/${row.previous}`, observedAt: timestamp(row.funded!.status.block_time * 1000) }],
      };
    }) : [metric("btc-old-activity", "مدخلات قديمة ضمن العينة", "مدخل", base.fetchedAt && !incomplete ? 0 : null, base)],
  };
}
