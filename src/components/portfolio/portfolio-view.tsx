"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, Coins, Info, PieChart, Plus, Trash2, TriangleAlert, Wallet } from "lucide-react";
import { toast } from "sonner";
import { CRYPTO_ASSETS, getAssetConfig } from "@/config/assets";
import { ChangeBadge } from "@/components/common/change-badge";
import { SectionTitle } from "@/components/common/section-title";
import { StatCard } from "@/components/common/stat-card";
import { EmptyState } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuotes } from "@/hooks/use-quotes";
import type { Quote } from "@/lib/client/quotes";
import { onLocalChange, parseAmount } from "@/lib/client/local-data";
import { formatNumber, formatPercent, formatPrice, formatRelative } from "@/lib/formatters";
import { buildHoldings, OversoldError, valuePortfolio, type Position, type Trade } from "@/lib/portfolio/ledger";
import { PORTFOLIO_KEY, readTrades, writeTrades } from "@/lib/portfolio/store";
import { reportPath } from "@/lib/routes";

const usd = (v: number | null | undefined) =>
  v == null ? "غير متاح" : `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (v: number | null | undefined) => (v != null && v > 0 ? `+${usd(v)}` : usd(v));
const toneOf = (v: number | null | undefined) => (v == null || v === 0 ? "neutral" : v > 0 ? "positive" : "negative");
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};
const display = (symbol: string) => getAssetConfig(symbol)?.display ?? symbol;

function explain(e: unknown): string {
  if (e instanceof OversoldError) return `الكمية المملوكة من ${display(e.symbol)} في ${e.date} هي ${formatNumber(e.available, 8)} فقط، ولا تكفي لهذا البيع.`;
  return "تعذر الحفظ. تحقق من مساحة تخزين المتصفح.";
}

export function PortfolioView() {
  const [trades, setTrades] = useState<Trade[] | null>(null);
  useEffect(() => {
    const sync = () => setTrades(readTrades());
    sync();
    return onLocalChange(PORTFOLIO_KEY, sync);
  }, []);

  const symbols = useMemo(() => [...new Set((trades ?? []).map((t) => t.symbol))].sort(), [trades]);
  const q = useQuotes(symbols);
  const summary = useMemo(() => {
    try {
      return valuePortfolio(trades ?? [], q.data?.quotes ?? new Map());
    } catch {
      return null;
    }
  }, [trades, q.data]);

  /** يتحقق من السجل كاملًا قبل الحفظ */
  const commit = (next: Trade[]): boolean => {
    try {
      buildHoldings(next);
      if (!writeTrades(next)) throw new Error("storage");
      return true;
    } catch (e) {
      toast.error(explain(e));
      return false;
    }
  };

  const metas = [...(q.data?.quotes.values() ?? [])].map((x) => x.meta);
  const oldest = metas.map((m) => m.dataTime ?? m.fetchedAt).sort()[0];
  const stale = metas.some((m) => m.isStale);

  return (
    <div className="space-y-6">
      <div className="workspace-heading" data-area="macro">
        <h1 className="font-bold">المحفظة</h1>
        <p className="text-sm text-muted-foreground">سجّل عمليات الشراء والبيع لترى قيمة ما تملكه وربحك الفعلي.</p>
      </div>
      <p className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
        <Info className="mt-1 size-4 shrink-0" aria-hidden />
        <span>
          تبقى صفقاتك في هذا المتصفح ولا تُرسل إلى أي خادم. خذ منها{" "}
          <Link href="/data" prefetch={false} className="text-primary underline">نسخة احتياطية</Link>{" "}
          حتى لا تضيع عند مسح بيانات المتصفح.
        </span>
      </p>

      {trades === null ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          {trades.length > 0 && !summary && (
            <p role="alert" className="rounded-xl border border-negative/40 bg-negative/5 p-4 text-sm">تحتوي الصفقات المحفوظة على بيع أكبر من الكمية المملوكة. صحّح السجل أدناه لتظهر الحسابات.</p>
          )}
          {trades.length > 0 && summary && (
            <section aria-label="ملخص المحفظة" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 xl:grid-cols-4">
                {q.isLoading ? (
                  Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-32" />)
                ) : (
                  <>
                    <StatCard label="القيمة الحالية" icon={Wallet} concept="macro" value={usd(summary.value)} change={summary.change24h} changeLabel="24 ساعة" hint="خلال 24 ساعة" />
                    <StatCard label="ربح أو خسارة مفتوحة" icon={ArrowDownUp} concept="technical" value={signed(summary.profit)} tone={toneOf(summary.profit)} change={summary.profitPct} hint="من التكلفة" />
                    <StatCard label="ربح أو خسارة محققة" icon={Coins} concept="opportunity" value={signed(summary.realized)} tone={toneOf(summary.realized)} hint="من عمليات البيع" />
                    <StatCard label="تكلفة المراكز المفتوحة" icon={PieChart} concept="structure" value={usd(summary.positions.reduce((s, p) => s + p.cost, 0))} hint="شاملة رسوم الشراء" />
                  </>
                )}
              </div>
              {oldest && (
                <p className="text-xs text-muted-foreground">
                  الأسعار من {[...new Set(metas.map((m) => m.source))].join(" و")}، {formatRelative(oldest)}
                  {stale && <span className="text-risk"> · بعضها غير محدّث</span>}
                </p>
              )}
              {!q.isLoading && summary.unpriced.length > 0 && (
                <p className="flex gap-2 rounded-xl border border-risk/40 bg-risk/10 p-3 text-sm">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-risk" aria-hidden />
                  لا يتوفر سعر الآن لـ {summary.unpriced.map(display).join("، ")}. القيمة والربح المفتوح أعلاه لا يشملانها.
                </p>
              )}
              {summary.positions.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                  {summary.positions.map((p) => <PositionCard key={p.symbol} position={p} loading={q.isLoading} />)}
                </div>
              )}
            </section>
          )}
          <TradeForm onAdd={(t) => commit([...trades, t])} quotes={q.data?.quotes} />
          <section>
            <SectionTitle title="سجل الصفقات" icon={ArrowDownUp} concept="structure" />
            {trades.length === 0 ? (
              <EmptyState icon={Wallet} title="لم تُسجّل أي صفقة بعد" description="أضف أول عملية شراء من النموذج أعلاه لتظهر قيمة محفظتك." />
            ) : (
              <Card className="divide-y">
                {[...trades].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).map((t) => (
                  <TradeRow key={t.id} trade={t} onDelete={() => {
                    if (!commit(trades.filter((x) => x.id !== t.id))) return;
                    toast.success("حُذفت الصفقة", { action: { label: "تراجع", onClick: () => commit([...readTrades().filter((x) => x.id !== t.id), t]) }, duration: 8000 });
                  }} />
                ))}
              </Card>
            )}
          </section>
          <p className="text-xs leading-relaxed text-muted-foreground">يُحسب الربح بطريقة متوسط التكلفة، وقد يختلف عن الطريقة الضريبية المطلوبة في بلدك. ليست نصيحة مالية.</p>
        </>
      )}
    </div>
  );
}

function PositionCard({ position: p, loading }: { position: Position; loading: boolean }) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{display(p.symbol)}</h3>
          <p className="text-xs text-muted-foreground">{getAssetConfig(p.symbol)?.nameAr}</p>
        </div>
        {loading ? <Skeleton className="h-6 w-24" /> : (
          <div className="text-end">
            <div className="num text-lg font-semibold">{usd(p.value)}</div>
            <ChangeBadge value={p.profitPct} label="الربح من التكلفة" />
          </div>
        )}
      </div>
      {p.share != null && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-macro" style={{ width: `${p.share}%` }} /></div>
          <span><span className="num">{formatPercent(p.share, { sign: false, digits: 1 })}</span> من المحفظة</span>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Item label="الكمية" value={formatNumber(p.quantity, 8)} />
        <Item label="السعر الآن" value={loading ? "…" : formatPrice(p.price)} />
        <Item label="متوسط التكلفة" value={formatPrice(p.averageCost)} />
        <Item label="الربح أو الخسارة" value={loading ? "…" : signed(p.profit)} />
      </dl>
      <Link href={reportPath(p.symbol)} prefetch={false} className="text-sm font-medium text-primary hover:underline">تقرير {display(p.symbol)}</Link>
    </Card>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted-foreground">{label}</dt><dd><span className="num">{value}</span></dd></div>;
}

function TradeRow({ trade: t, onDelete }: { trade: Trade; onDelete: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 p-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <Badge variant={t.side === "buy" ? "technical" : "structure"}>{t.side === "buy" ? "شراء" : "بيع"}</Badge>
          <span className="num">{formatNumber(t.quantity, 8)} {display(t.symbol)}</span>
          <span className="text-muted-foreground">بسعر</span>
          <span className="num">{formatPrice(t.price)}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="num">{t.date}</span> · الإجمالي <span className="num">{usd(t.quantity * t.price)}</span>
          {t.fee > 0 && <> · الرسوم <span className="num">{usd(t.fee)}</span></>}
        </p>
      </div>
      <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`حذف صفقة ${display(t.symbol)} بتاريخ ${t.date}`}><Trash2 /></Button>
    </div>
  );
}

const BLANK = { quantity: "", price: "", fee: "" };

function TradeForm({ onAdd, quotes }: { onAdd: (t: Trade) => boolean; quotes?: Map<string, Quote> }) {
  const [side, setSide] = useState<Trade["side"]>("buy");
  const [symbol, setSymbol] = useState("BTC");
  const [date, setDate] = useState("");
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  useEffect(() => setDate(today()), []);
  const current = quotes?.get(symbol)?.price;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = parseAmount(form.quantity);
    const price = parseAmount(form.price);
    const fee = form.fee.trim() ? parseAmount(form.fee) : 0;
    if (!quantity || quantity > 1e15) return setError({ field: "quantity", text: "أدخل كمية أكبر من صفر." });
    if (price === null || price > 1e12) return setError({ field: "price", text: "أدخل سعر الوحدة بالدولار." });
    if (fee === null || fee > 1e12) return setError({ field: "fee", text: "أدخل الرسوم رقمًا أو اتركها فارغة." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) return setError({ field: "date", text: "اختر تاريخًا لا يتجاوز اليوم." });
    setError(null);
    if (!onAdd({ id: crypto.randomUUID(), symbol, side, quantity, price, fee, date, createdAt: Date.now() })) return;
    setForm(BLANK);
    toast.success(side === "buy" ? "أُضيفت عملية الشراء" : "أُضيفت عملية البيع");
  };

  const field = (id: keyof typeof BLANK, label: string, hint?: React.ReactNode) => (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={`trade-${id}`}>{label}</Label>
      <Input id={`trade-${id}`} inputMode="decimal" autoComplete="off" dir="ltr" value={form[id]} onChange={(e) => setForm((f) => ({ ...f, [id]: e.target.value }))}
        aria-invalid={error?.field === id} aria-describedby={error?.field === id ? "trade-error" : undefined} />
      {hint}
    </div>
  );

  return (
    <Card className="p-4">
      <SectionTitle title="صفقة جديدة" icon={Plus} concept="macro" />
      <form onSubmit={submit} noValidate className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="grid content-start gap-1.5">
            <Label htmlFor="trade-side">العملية</Label>
            <Select id="trade-side" value={side} onChange={(e) => setSide(e.target.value as Trade["side"])}><option value="buy">شراء</option><option value="sell">بيع</option></Select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="trade-symbol">العملة</Label>
            <Select id="trade-symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {CRYPTO_ASSETS.map((a) => <option key={a.symbol} value={a.symbol}>{a.display} — {a.nameAr}</option>)}
            </Select>
          </div>
          <div className="grid content-start gap-1.5">
            <Label htmlFor="trade-date">التاريخ</Label>
            <Input id="trade-date" type="date" dir="ltr" value={date} max={date ? today() : undefined} onChange={(e) => setDate(e.target.value)} aria-invalid={error?.field === "date"} aria-describedby={error?.field === "date" ? "trade-error" : undefined} />
          </div>
          {field("quantity", "الكمية")}
          {field("price", "سعر الوحدة ($)", current != null && (
            <button type="button" className="text-start text-xs font-medium text-primary hover:underline" onClick={() => setForm((f) => ({ ...f, price: String(current) }))}>
              استخدم السعر الحالي <span className="num">{formatPrice(current)}</span>
            </button>
          ))}
          {field("fee", "الرسوم ($، اختياري)")}
        </div>
        {error && <p id="trade-error" role="alert" className="text-sm text-negative">{error.text}</p>}
        <Button type="submit"><Plus />إضافة الصفقة</Button>
      </form>
    </Card>
  );
}
