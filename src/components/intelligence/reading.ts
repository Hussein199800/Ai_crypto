import type { Metric, Section } from "@/lib/market-intelligence/types";

const contexts: Record<string, string> = {
  macro: "قارن إغلاق الأسهم والعائد والتقلب في اليوم نفسه قبل تعديل تقدير المخاطر.",
  futures: "التمويل الموجب يعني أن حاملي مراكز الشراء يدفعون للبائعين. راقب حجم المراكز المفتوحة لمعرفة إن كان التعرض للرافعة يتوسع.",
  options: "ارتفاع التقلب الضمني يعني أن السوق يسعّر حركة أوسع في أي من الاتجاهين. راجع المسافة إلى الإبطال.",
  etf: "قارن صافي آخر جلسة بمجموع خمس جلسات لمعرفة إن كان الطلب على الصناديق مستمراً.",
  liquidations: "تصفية مراكز الشراء تعني بيعاً قسرياً حدث بالفعل. راقب استقرار السعر بعد موجة التصفية.",
  network: "قارن تغير العناوين النشطة بتغير المعاملات. ارتفاعهما معاً يشير إلى اتساع استخدام الشبكة.",
  "bitcoin-activity": "انتقال وحدات قديمة يستحق متابعة وجهتها. البيع يحتاج إلى دليل إضافي.",
  "spot-technical": "قارن زخم بيتكوين وإيثيريوم على شموع الأربع ساعات، وتحقق من الدعم والإبطال قبل الدخول.",
  polymarket: "اقرأ احتمال كل عقد مع تاريخ إغلاقه. الفارق الواسع بين العرض والطلب يضعف دقة السعر.",
  kalshi: "يعكس سعر «نعم» توقع المتداولين للحدث المحدد. تحقق من حجم التداول قبل الاعتماد عليه.",
};

export function sectionReading(s: Section) {
  const fresh = s.metrics.filter(m => m.value !== null && !m.evidence.stale && m.evidence.fetchedAt);
  const get = (key: string) => fresh.find(m => m.key === key)?.value;
  if (!fresh.length) return { tone: "muted", label: "حكم مؤجّل", message: "لا توجد قراءة حديثة يمكن بناء قرار عليها في هذا القسم." };
  const liquidity = s.key === "liquidity";
  if (liquidity || s.key === "dominance") {
    const value = get(liquidity ? "stable-week" : "market-change");
    if (value != null && value !== 0) {
      if (value < 0) return { tone: "caution", label: "تريّث", message: liquidity
        ? "تقلّص معروض العملات المستقرة هذا الأسبوع. انتظر تأكيد الطلب قرب الدعم قبل التفكير بالشراء."
        : "تراجعت القيمة السوقية خلال يوم. راقب ثبات الدعم قبل اعتبار الارتداد بداية تعافٍ." };
      return { tone: "positive", label: "عامل داعم", message: liquidity
        ? "ازداد المعروض المستقر هذا الأسبوع. راقب إن كان حجم الشراء عند الدعم يؤكد وصول السيولة إلى السوق."
        : "ارتفعت القيمة السوقية خلال يوم. تحقق من مشاركة العملة التي تتابعها في الارتفاع." };
    }
    return { tone: "context", label: "للمراقبة", message: value === 0 ? "لم تتغير القراءة المرجعية خلال الفترة. انتظر تغيراً يؤكده الحجم." : "القراءات المتاحة لا تكفي لتحديد اتجاه التغير." };
  }
  if (s.key === "etf" || s.key === "futures" || s.key === "network") {
    const choice = s.key === "etf" ? get("BTC-etf-five") : s.key === "futures" ? get("BTC-oi-change") : get("btc-AdrActCnt-week");
    if (choice != null && choice !== 0) {
      const message = s.key === "etf"
        ? choice > 0 ? "صناديق بيتكوين استقبلت أموالاً صافية عبر خمس جلسات. راقب استمرار الطلب في الجلسة المقبلة." : "خرجت أموال صافية من صناديق بيتكوين عبر خمس جلسات. راقب إن كان السعر يصمد رغم الخروج."
        : s.key === "futures"
          ? choice > 0 ? "ارتفعت القيمة الاسمية لمراكز بيتكوين المفتوحة منذ أمس. تحقّق من التمويل قبل تفسير الزيادة كطلب شراء." : "انخفضت القيمة الاسمية لمراكز بيتكوين المفتوحة منذ أمس. راقب إن كان حجم التداول الفوري يدعم حركة السعر."
          : choice > 0 ? "زاد عدد عناوين بيتكوين النشطة مقارنة بالأسبوع الماضي. راجع عدد المعاملات لتأكيد اتساع النشاط." : "قلّ عدد عناوين بيتكوين النشطة مقارنة بالأسبوع الماضي. راقب إن استمر التراجع في المعاملات أيضاً.";
      return { tone: s.key === "etf" ? choice > 0 ? "positive" : "caution" : "context", label: "ما دلالة التغيّر؟", message };
    }
  }
  if (s.key === "liquidations") {
    const long = get("BTC-long-liquidation"), short = get("BTC-short-liquidation");
    if (long != null && short != null && long !== short) return { tone: "caution", label: "تصفية قسرية", message: long > short
      ? "خسرت مراكز شراء بيتكوين أكثر من مراكز البيع في اليوم المكتمل. راقب استقرار السعر بعد البيع القسري."
      : "تركّزت خسائر التصفية في مراكز بيع بيتكوين. قد يكون إغلاقها قد ساهم في ضغط الشراء خلال اليوم المكتمل." };
  }
  return { tone: "context", label: "كيف تقرأ الإشارة؟", message: contexts[s.key] ?? "راجع فترة القياس وتوقيت المصدر قبل ربط هذه القراءة بحركة السعر." };
}

export function metricReading(m: Metric): string | undefined {
  if (m.value === null || m.evidence.stale) return;
  if (m.previous !== undefined) {
    const delta = m.value - m.previous;
    return delta === 0 ? "استقر عند القراءة السابقة." : `${delta > 0 ? "ارتفع" : "انخفض"} عن القراءة السابقة بمقدار ${Number(Math.abs(delta).toPrecision(4))} ${m.unit === "%" ? "نقطة مئوية" : m.unit}.`;
  }
  if (m.key.endsWith("-oi-change")) return m.value === 0 ? "استقر حجم التعرض الاسمي للعقود." : m.value > 0 ? "زاد التعرض الاسمي في العقود منذ أمس. قد يساهم تغير السعر نفسه في الزيادة." : "انخفض التعرض الاسمي في العقود منذ أمس. قد يساهم تغير السعر نفسه في الانخفاض.";
  if (m.key.endsWith("-funding")) return m.value === 0 ? "لا دفعة تمويل بين الطرفين عند هذا المعدل." : m.value > 0 ? "أصحاب مراكز الشراء يدفعون التمويل للبائعين." : "أصحاب مراكز البيع يدفعون التمويل للمشترين.";
  if (m.key.endsWith("-ask-depth")) return "قيمة أوامر البيع المعروضة قرب السعر الآن. يمكن سحبها قبل التنفيذ.";
  if (m.key.endsWith("-bid-depth")) return "قيمة طلبات الشراء القريبة من السعر. راقب بقاءها عند الاقتراب من الدعم.";
  if (m.key.endsWith("-put-call")) return m.value > 1 ? "عقود خيار البيع المفتوحة أكثر من عقود خيار الشراء." : m.value < 1 ? "عقود خيار الشراء المفتوحة أكثر من عقود خيار البيع." : "الجانبان متساويان في العقود المفتوحة.";
}
