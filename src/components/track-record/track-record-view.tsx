import { CalendarRange, FlaskConical, ListChecks, Scale } from "lucide-react";
import { ConceptIcon } from "@/components/common/concept-icon";
import { SectionTitle } from "@/components/common/section-title";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatNumber, formatPercent } from "@/lib/formatters";
import { MIN_GROUP, verdictOf, type GroupStats, type TrackRecord, type Verdict, type WindowStats } from "@/lib/track-record/stats";

const STANCE: Record<string, { title: string; note: string }> = {
  positive: { title: "إشارة إيجابية", note: "شراء محتمل أو تدريجي" },
  neutral: { title: "محايد", note: "انتظار" },
  negative: { title: "إشارة سلبية", note: "تقليل المخاطرة أو عدم شراء" },
};
const VERDICT: Record<Verdict, { label: string; variant: "technical" | "risk" | "neutral" }> = {
  supported: { label: "فارق مثبت", variant: "technical" },
  opposite: { label: "عكس المتوقع", variant: "risk" },
  unproven: { label: "فارق غير مثبت", variant: "neutral" },
};
const WINDOWS = [
  { key: "r7", days: "7 أيام" },
  { key: "r30", days: "30 يومًا" },
] as const;

const points = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`;

export function headline(record: TrackRecord): { title: string; text: string } {
  const signals = WINDOWS.flatMap((w) => record.windows[w.key].stances.filter((s) => s.key !== "neutral").map(verdictOf));
  const supported = signals.filter((v) => v === "supported").length;
  if (signals.includes("opposite")) {
    return { title: "بعض الإشارات جاءت عكس المتوقع", text: "راجع الجدول قبل الاعتماد على أي إشارة." };
  }
  if (supported === signals.length) {
    return { title: "الإشارات تميّزت عن المتوسط في هذه الفترة", text: "الأداء السابق لا يضمن تكراره." };
  }
  if (supported > 0) {
    return { title: "الفارق مثبت لبعض الإشارات فقط", text: "راجع الجدول لمعرفة أيها، والأداء السابق لا يضمن تكراره." };
  }
  return {
    title: "لم يثبت أن الدرجة تتنبأ باتجاه السعر",
    text: "لم تختلف حركة السعر بعد الإشارات الإيجابية أو السلبية عن متوسط السوق اختلافًا يمكن تمييزه عن الصدفة. استخدم التقرير لفهم حالة السوق ومستوياته ومخاطره، ولا تتخذ قرار شراء أو بيع بناءً على الدرجة وحدها.",
  };
}

export function TrackRecordView({ record }: { record: TrackRecord }) {
  const h = headline(record);
  return (
    <div className="space-y-8">
      <div className="workspace-heading" data-area="structure">
        <h1 className="font-bold">سجل الأداء</h1>
        <p className="text-sm text-muted-foreground">أعدنا تشغيل محرك التقارير على {formatNumber(record.samples, 0)} حالة سابقة، وقسنا ما حدث للسعر بعدها.</p>
      </div>

      <section aria-labelledby="verdict" className="flex flex-col gap-4 rounded-2xl border border-structure/30 bg-structure/10 p-5 sm:flex-row sm:p-6">
        <ConceptIcon icon={Scale} concept="structure" size="lg" />
        <div className="space-y-2">
          <h2 id="verdict" className="text-xl font-bold leading-snug">{h.title}</h2>
          <p className="max-w-3xl leading-relaxed">{h.text}</p>
          <p className="text-sm text-muted-foreground">
            من {formatDate(record.from)} إلى {formatDate(record.to)} · {record.symbols.length} عملة · حُسب في {formatDate(record.generatedAt)}
          </p>
        </div>
      </section>

      {WINDOWS.map((w) => <WindowSection key={w.key} days={w.days} stats={record.windows[w.key]} />)}

      <section>
        <SectionTitle title="هل تغيّر الأداء بين السنوات؟" subtitle="متوسط تغير السعر بعد 30 يومًا." icon={CalendarRange} concept="structure" />
        <Card>
          <Table>
            <TableHeader><TableRow><TableHead>السنة</TableHead><TableHead>كل الحالات</TableHead><TableHead>بعد إشارة إيجابية</TableHead><TableHead>بعد إشارة سلبية</TableHead></TableRow></TableHeader>
            <TableBody>
              {record.windows.r30.years.map((y) => (
                <TableRow key={y.year}>
                  <TableCell><span className="num font-medium">{y.year}</span></TableCell>
                  <TableCell><span className="num">{formatPercent(y.baseline)}</span></TableCell>
                  <TableCell>{y.positive == null ? "لا إشارات" : <span className="num">{formatPercent(y.positive)}</span>}</TableCell>
                  <TableCell>{y.negative == null ? "لا إشارات" : <span className="num">{formatPercent(y.negative)}</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle title="كيف أُجري الاختبار؟" icon={ListChecks} concept="technical" />
          <ul className="list-outside list-disc space-y-2 ps-5 text-sm leading-relaxed">
            <li>يعمل المحرك نفسه المستخدم في التقارير، بالأوزان والعتبات الحالية وبالأفق المتوسط.</li>
            <li>في بداية كل أسبوع يرى الشموع المكتملة حتى ذلك الوقت فقط، ثم يُقاس السعر بعد 7 و30 يومًا.</li>
            <li>يُقارن كل نوع إشارة بمتوسط كل الحالات، لأن السوق الصاعد يجعل أي إشارة شراء تبدو ناجحة.</li>
            <li>يُسمى الفارق مثبتًا إذا ابتعد مجال الثقة 95% كاملًا عن الصفر. يُحسب المجال بكتل زمنية من خمسة أسابيع لأن العملات تتحرك معًا.</li>
          </ul>
        </div>
        <div>
          <SectionTitle title="حدود الاختبار" icon={FlaskConical} concept="risk" />
          <ul className="list-outside list-disc space-y-2 ps-5 text-sm leading-relaxed">
            <li>لا يشمل إطار 15 دقيقة (وزنه 5%) ولا هيمنة بيتكوين وتيثر ولا الأخبار، لغياب تاريخ مجاني لها. تنخفض لذلك جودة البيانات المحسوبة، فتقترب الدرجات من 50 وتقل الإشارات القوية عن التقارير الحية.</li>
            <li>يشمل العملات المدعومة اليوم فقط، ولا يشمل عملات انهارت أو أُلغي إدراجها، وهذا يميل بالمتوسط إلى الأعلى.</li>
            <li>العوائد بلا رسوم ولا انزلاق سعري، وهي قياس للإشارة وليست استراتيجية تداول.</li>
            <li>الأداء السابق لا يضمن النتائج المستقبلية. ليست نصيحة مالية.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

function WindowSection({ days, stats }: { days: string; stats: WindowStats }) {
  return (
    <section>
      <SectionTitle title={`بعد ${days}`} icon={Scale} concept="macro"
        subtitle={`في كل الحالات: ارتفع السعر في ${formatNumber(stats.baseline.upRate, 0)}% منها، ومتوسط التغير ${stats.baseline.mean == null ? "غير متاح" : `\u2066${formatPercent(stats.baseline.mean)}\u2069`}.`} />
      <div className="grid gap-3 md:grid-cols-3">{stats.stances.map((s) => <StanceCard key={s.key} group={s} />)}</div>
      <details className="mt-3 rounded-xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">التفصيل حسب نطاق الدرجة</summary>
        <Table className="mt-3">
          <TableHeader><TableRow><TableHead>الدرجة</TableHead><TableHead>الحالات</TableHead><TableHead>ارتفع السعر</TableHead><TableHead>متوسط التغير</TableHead><TableHead>الوسيط</TableHead><TableHead>الفارق عن المتوسط</TableHead></TableRow></TableHeader>
          <TableBody>
            {stats.bands.map((b) => (
              <TableRow key={b.key}>
                <TableCell><span className="num font-medium">{b.key.replace("-", "–")}</span></TableCell>
                <TableCell><span className="num">{formatNumber(b.count, 0)}</span></TableCell>
                {b.count === 0 ? <TableCell colSpan={4} className="text-muted-foreground">لم تظهر هذه الدرجة في الاختبار</TableCell> : (
                  <>
                    <TableCell><span className="num">{formatNumber(b.upRate, 0)}%</span></TableCell>
                    <TableCell><span className="num">{formatPercent(b.mean)}</span></TableCell>
                    <TableCell><span className="num">{formatPercent(b.median)}</span></TableCell>
                    <TableCell><Edge group={b} /></TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </section>
  );
}

function Edge({ group: g }: { group: GroupStats }) {
  if (g.edge == null) return <>غير متاح</>;
  return <span className="whitespace-nowrap"><span className="num">{points(g.edge)}</span> نقطة{g.edgeRange && <span className="block text-xs text-muted-foreground">بين <span className="num">{points(g.edgeRange[0])}</span> و<span className="num">{points(g.edgeRange[1])}</span></span>}</span>;
}

function StanceCard({ group: g }: { group: GroupStats }) {
  const meta = STANCE[g.key];
  const verdict = VERDICT[verdictOf(g)];
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="font-semibold">{meta.title}</h3><p className="text-xs text-muted-foreground">{meta.note}</p></div>
        {g.key !== "neutral" && g.count >= MIN_GROUP && <Badge variant={verdict.variant}>{verdict.label}</Badge>}
      </div>
      {g.count === 0 ? <p className="text-sm text-muted-foreground">لم تظهر هذه الإشارة في الاختبار.</p> : (
        <>
          <div><span className="num text-3xl font-semibold">{formatNumber(g.upRate, 0)}%</span><span className="ms-2 text-sm text-muted-foreground">ارتفع السعر بعدها</span></div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">متوسط التغير</dt><dd><span className="num">{formatPercent(g.mean)}</span></dd></div>
            <div><dt className="text-xs text-muted-foreground">عدد الحالات</dt><dd><span className="num">{formatNumber(g.count, 0)}</span></dd></div>
            <div className="col-span-2"><dt className="text-xs text-muted-foreground">الفارق عن متوسط كل الحالات</dt><dd><Edge group={g} /></dd></div>
          </dl>
        </>
      )}
    </Card>
  );
}
