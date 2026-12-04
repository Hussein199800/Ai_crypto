# AGENTS.md — دليل التصميم والتنسيق لمشروع CryptoScope AI

> هذا الملف لأي نموذج أو أداة (Codex، Claude Code، Cursor…). **اقرأه كله قبل أن تلمس أي ملف، ونفّذ بالترتيب، ولا تتخطَّ مرحلة.**
> المالك: حسين الطويل. يكتب بالعربية، فأجب بالعربية دائماً (الشرح والـcommit والـPR).
> كل أرقام الألوان في هذا الملف **اختُبرت فعلاً** بفحص التباين (WCAG 4.5:1) في الوضعين. لا تغيّر رقماً منها إلا إذا فشل `scripts/check-contrast.mjs`.

---

## 0) المهمة في سطرين

حسّن **المظهر والترتيب والألوان والتجربة البصرية** لكل صفحات الموقع، دون تغيير أي منطق أو حساب أو API أو بيانات.
الهدف: واجهة متعددة الألوان بنظام واضح (لكل مفهوم لون ثابت يُفهم من نظرة واحدة)، تعمل بإتقان في الفاتح والداكن وعلى كل المقاسات، بالعربية RTL.

## 1) المشروع في 10 أسطر

- Next.js 15 (App Router) + React 19 + Tailwind 3.4 + مكوّنات على نمط shadcn في `src/components/ui`.
- الثيم عبر `next-themes` (`src/components/providers.tsx`)، والخطوط: IBM Plex Sans Arabic للنص وJetBrains Mono للأرقام (الصنف `.num`).
- الرسوم: `recharts` (التقارير) و`lightweight-charts` (صفحة الرسوم) — الثاني يرسم على canvas ولا يفهم متغيرات CSS.
- الصفحات: `/` (لوحة السوق) · `/intelligence` (تحليل السوق) · `/reports` و`/reports/[symbol]` و`/reports/[symbol]/print` · `/charts` · `/tools` · `/watchlist` · `/alerts` · `/login` `/register` `/forgot-password` `/reset-password` `/verify-email` · `/about` · `error` و`not-found`.
- التنقل: شريط جانبي ثابت من `lg` (1024px) فأكثر (`.site-content` يزيح 14rem)، وقائمة منزلقة على ما دونه. الملف `src/components/layout/site-header.tsx`.
- الغلاف الكبير `MarketCover` (`src/components/layout/market-cover.tsx`) وتنسيقه `.market-cover*` في `src/app/globals.css` بألوان مكتوبة يدوياً.
- النشر: GitHub Pages **نسخة ثابتة** (`npm run build:pages` ← مجلد `out/`) تُنشر تلقائياً عند الدفع إلى `main` أو `master` أو `ccr-3a885637-eow3xk`، وتشغّل `npm test` قبل البناء.
- أوامر التحقق: `npm run lint` · `npm run typecheck` · `npm test` (vitest) · `npm run build:pages`.
- نسخة Node.js الكاملة تحتاج PostgreSQL؛ **لا تحتاجها** لعملك هنا (الواجهة فقط).
- بيانات المتصفح المحلية مفاتيحها `cryptoscope:reports:v1` و`cryptoscope:snapshots:v1` و`cryptoscope:tool-favorites:v1` و`cryptoscope:watchlist:v1`.

## 2) القواعد الحمراء (مخالفتها = ارفض العمل واسأل)

1. **لا تغيّر منطقاً ولا حسابات:** ممنوع تعديل `src/lib/**` و`src/app/api/**` و`prisma/**` و`tests/**` (يجوز إضافة اختبارات جديدة فقط) و`scripts/build-pages.mjs` و`.github/workflows/**`.
2. **لا تغيّر أسماء مفاتيح التخزين المحلي** ولا شكل البيانات المخزّنة. لا `localStorage.clear()` أبداً. إن أضفت إعداداً جديداً فمفتاحه `cryptoscope:ui:v1` وإضافي فقط.
3. **لا ترفع على `main` ولا `master` ولا `ccr-3a885637-eow3xk`** (كلها تنشر الموقع الحي). اعمل على فرع `codex/visual-system-v1` وافتح Pull Request فقط. الدمج قرار المالك.
4. **لا مكتبات جديدة** (لا Framer Motion ولا غيره). كل شيء بـTailwind وCSS الحالي.
5. **لا تحذف ولا تغيّر نصوصاً عربية** إلا للتنسيق (مثلاً التفاف سطر). التنبيه القانوني «ليست نصيحة مالية» يبقى ظاهراً كما هو.
6. **لا تكتب hex في ملفات `tsx`/`ts`** بعد المرحلة 1 (باستثناء لوحة الرسم في المرحلة 6 عبر `useChartPalette`، وملفي PDF في `src/lib/market-intelligence/pdf*.ts` فلا تلمسهما).
7. **لا تنسخ هوية Work_1** (التيتانيوم والنحاس). المبادئ تنتقل والشكل لا؛ هوية هذا المشروع بنفسجي-حبري + ألوان المفاهيم أدناه.
8. **لا تُسقط الاتجاه RTL:** استخدم الخصائص المنطقية فقط (`ms-` `me-` `ps-` `pe-` `start-` `end-` `border-s` `text-start`)، ولا `ml-` `mr-` `pl-` `pr-` `left-` `right-` `text-left` `text-right` في أي كود جديد أو معدَّل.
9. **لا نقطتان `…` لقطع النص:** ممنوع `truncate` و`text-ellipsis` و`line-clamp` إلا إن قابله زر «عرض المزيد». يوجد حالياً 6 استعمالات (`grep -rnE 'truncate|text-ellipsis|line-clamp' src --include=*.tsx`): راجع كلاً منها، وأضف «عرض المزيد» أو أزل القطع.
10. **إن احتجت قراراً من المالك:** لا توقف العمل. اكتب السؤال في وصف الـPR بخيارات مرقّمة والأفضل أولاً، واعمل بالأفضل.

## 3) التشخيص (ما وُجد فعلاً في الكود الحالي)

| # | المشكلة | الدليل | العلاج |
|---|---|---|---|
| 1 | كل رؤوس الأقسام أيقونتها خضراء | `section-title.tsx`: `border-positive/40 bg-positive/10 text-positive` ثابتة | المرحلة 3: لون حسب المفهوم |
| 2 | الأخضر/الأحمر/الأصفر/السماوي بـhex ثابت **يفشل التباين في الفاتح** | `tailwind.config.ts`: `#22C55E` على الأبيض = 2.28 · `#EF4444` = 3.76 · `#F59E0B` = 2.15 · `#38BDF8` = 2.14 (المطلوب 4.5) | المرحلة 1: ربطها بمتغيرات لكل وضع |
| 3 | الوضع الداكن مثبّت | `layout.tsx` فيه `className="dark"` و`ThemeProvider defaultTheme="dark" enableSystem={false}`، والزر ثنائي فقط | المرحلة 2 |
| 4 | بقايا هوية خضراء قديمة بين ألوان بنفسجية | `themeColor: "#061512"` · `--secondary` داكن `169 48% 13.5%` · `--foreground` فاتح `170 40% 10%` · `--muted-foreground` `168 10% 38%` · `--accent` فاتح `165 22% 90%` | المرحلة 1 |
| 5 | `--destructive-foreground` على `--destructive` في الداكن = 3.76 (<4.5) | نتيجة `check-contrast.mjs` | المرحلة 1 |
| 6 | ألوان الغلاف hex مبعثرة (`#413262` `#312641` `#141223` `#4d426b` `#c9c4da` `#e2dbff` `#655b7e` `#ad9bd5` …) | `globals.css` من `.market-cover` | المرحلة 4 |
| 7 | ألوان الرسوم hex | `chart-workspace.tsx` · `report-price-chart.tsx` · `score-gauge.tsx` · `dashboard-view.tsx` · `login-form.tsx` | المرحلة 6 |
| 8 | نص بحجم 11px و10px (14 موضعاً `text-[11px]`/`text-[10px]`) | بحث في `src` | رفعها إلى `text-xs` (12px) |
| 9 | أزرار وأهداف لمس أقل من 44px | `Button`: `h-10` الافتراضي و`h-9` للصغير؛ وُجد `h-8` و`h-9` في 10 مواضع | المرحلة 3 |
| 10 | بطاقات المؤشرات متطابقة الشكل فتبدو الصفحة رتيبة | `stat-card.tsx`: الفرق بلون النص والإطار فقط | المرحلة 3 |

## 4) نظام الألوان (القلب)

### 4.1 المفاهيم (لكل مفهوم لون ثابت في كل الصفحات)

| المفهوم | المتغير | الدرجة (Hue) | أين يظهر |
|---|---|---|---|
| الماكرو والعام | `--c-macro` | 248 نيلي (= لون الهوية) | إجمالي القيمة السوقية، النتيجة العامة، الرئيسية |
| السيولة | `--c-liquidity` | 199 سماوي | حجم التداول، السيولة، الرسوم البيانية |
| التحليل الفني | `--c-technical` | 172 تركوازي | الاتجاه، المستويات، المؤشرات |
| بنية السوق | `--c-structure` | 285 بنفسجي | هيمنة BTC.D، السوق العام، التقارير |
| التوقعات والمشاعر | `--c-prediction` | 328 وردي | الخوف والطمع، السيناريوهات، أسواق التنبؤ، المفضلة |
| المخاطر والتنبيه | `--c-risk` | 38 كهرماني | المخاطر، USDT.D، التنبيهات |
| الفرص والزخم | `--c-opportunity` | 84 ليموني | أفضل الفرص، الزخم، الأدوات |
| صعود / إيجابي | `--c-positive` | 142 أخضر | تغير موجب فقط |
| هبوط / سلبي | `--c-negative` | 0 أحمر | تغير سالب فقط |

**قواعد صارمة:**
- الأخضر والأحمر **لا يُستعملان إلا للصعود والهبوط**. ممنوع استعمالهما لتزيين قسم.
- لا يظهر أكثر من لونين مفهوميين في بطاقة واحدة (لون القسم + لون الاتجاه إن لزم).
- نص + أيقونة بلون المفهوم فوق خلفيته الخفيفة يبلغ 4.5:1 على الأقل (مُتحقَّق منه بالسكربت).
- المعنى لا يعتمد على اللون وحده: بجانب الأخضر/الأحمر سهم ▲▼ أو علامة +/−، وبجانب كل لون نص يدل عليه.

### 4.2 تعديلات `src/app/globals.css`

داخل `:root` (الفاتح) **أضف** ما يلي في آخر الكتلة، و**استبدل** قيم المتغيرات الموجودة بالقيم الجديدة:

```css
/* ألوان المفاهيم — الفاتح */
--c-macro: 248 55% 43%;
--c-liquidity: 199 90% 30%;
--c-technical: 172 80% 24%;
--c-structure: 285 65% 43%;
--c-prediction: 328 70% 42%;
--c-risk: 38 92% 29%;
--c-opportunity: 84 75% 25%;
--c-positive: 142 71% 26%;
--c-negative: 0 72% 45%;
```

```css
/* استبدالات في :root (إزالة بقايا الأخضر القديم) */
--foreground: 245 35% 11%;
--card-foreground: 245 35% 11%;
--popover-foreground: 245 35% 11%;
--secondary: 245 20% 92%;
--secondary-foreground: 245 35% 13%;
--muted-foreground: 245 12% 38%;
--accent: 245 25% 91%;
--accent-foreground: 245 35% 13%;
```

داخل `.dark` **أضف**:

```css
/* ألوان المفاهيم — الداكن */
--c-macro: 246 90% 82%;
--c-liquidity: 199 90% 62%;
--c-technical: 172 80% 56%;
--c-structure: 285 65% 74%;
--c-prediction: 328 70% 70%;
--c-risk: 38 92% 60%;
--c-opportunity: 84 75% 55%;
--c-positive: 142 71% 52%;
--c-negative: 0 72% 66%;
```

```css
/* استبدالات في .dark */
--secondary: 245 20% 16%;
--destructive: 0 72% 46%;
```

ثم شغّل `node scripts/check-contrast.mjs` — **يجب أن يطبع «كل الفحوص نجحت»** (72 فحصاً). إن فشل شيء فلا تكمل.

في كتلة `@media print` غيّر `color: #0b1f1b` إلى `#14142b` و`--foreground`/`--card-foreground` فيها إلى `245 35% 11%`. الطباعة تبقى دائماً فاتحة.

### 4.3 تعديلات `tailwind.config.ts`

في `theme.extend.colors` **استبدل** `positive` و`negative` و`warning` و`info` وأضف الباقي (كلها بصيغة تدعم الشفافية مثل `bg-macro/10`):

```ts
macro: "hsl(var(--c-macro) / <alpha-value>)",
liquidity: "hsl(var(--c-liquidity) / <alpha-value>)",
technical: "hsl(var(--c-technical) / <alpha-value>)",
structure: "hsl(var(--c-structure) / <alpha-value>)",
prediction: "hsl(var(--c-prediction) / <alpha-value>)",
risk: "hsl(var(--c-risk) / <alpha-value>)",
opportunity: "hsl(var(--c-opportunity) / <alpha-value>)",
positive: "hsl(var(--c-positive) / <alpha-value>)",
negative: "hsl(var(--c-negative) / <alpha-value>)",
warning: "hsl(var(--c-risk) / <alpha-value>)",   // مرادف للمخاطر
info: "hsl(var(--c-liquidity) / <alpha-value>)",  // مرادف للسيولة
```

بهذا **تُصلَح تلقائياً** كل استعمالات `text-positive` و`border-warning/40`… الموجودة (185 موضعاً) في الوضعين دون لمس ملفاتها. وفي `boxShadow` حوّل `glow` و`glow-red` إلى `0 0 0 1px hsl(var(--c-positive) / .35), 0 0 18px -4px hsl(var(--c-positive) / .35)` (وبالمثل للأحمر).

### 4.4 ملف جديد `src/lib/concepts.ts` (أسماء أصناف كاملة حتى لا يحذفها Tailwind)

```ts
export type Concept =
  | "macro" | "liquidity" | "technical" | "structure"
  | "prediction" | "risk" | "opportunity" | "positive" | "negative";

export const CONCEPT: Record<Concept, { label: string; text: string; soft: string; border: string; bar: string }> = {
  macro:       { label: "الماكرو",            text: "text-macro",       soft: "bg-macro/10 dark:bg-macro/15",             border: "border-macro/30",       bar: "border-s-macro" },
  liquidity:   { label: "السيولة",            text: "text-liquidity",   soft: "bg-liquidity/10 dark:bg-liquidity/15",     border: "border-liquidity/30",   bar: "border-s-liquidity" },
  technical:   { label: "التحليل الفني",      text: "text-technical",   soft: "bg-technical/10 dark:bg-technical/15",     border: "border-technical/30",   bar: "border-s-technical" },
  structure:   { label: "بنية السوق",         text: "text-structure",   soft: "bg-structure/10 dark:bg-structure/15",     border: "border-structure/30",   bar: "border-s-structure" },
  prediction:  { label: "التوقعات والمشاعر",  text: "text-prediction",  soft: "bg-prediction/10 dark:bg-prediction/15",   border: "border-prediction/30",  bar: "border-s-prediction" },
  risk:        { label: "المخاطر",            text: "text-risk",        soft: "bg-risk/10 dark:bg-risk/15",               border: "border-risk/30",        bar: "border-s-risk" },
  opportunity: { label: "الفرص والزخم",       text: "text-opportunity", soft: "bg-opportunity/10 dark:bg-opportunity/15", border: "border-opportunity/30", bar: "border-s-opportunity" },
  positive:    { label: "صعود",               text: "text-positive",    soft: "bg-positive/10 dark:bg-positive/15",       border: "border-positive/30",    bar: "border-s-positive" },
  negative:    { label: "هبوط",               text: "text-negative",    soft: "bg-negative/10 dark:bg-negative/15",       border: "border-negative/30",    bar: "border-s-negative" },
};
```

وملف `src/components/common/concept-icon.tsx`:

```tsx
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
```

## 5) الأوضاع (المرحلة 2)

- في `providers.tsx`: `defaultTheme="system"` و`enableSystem` (أزل `enableSystem={false}`).
- في `layout.tsx`: احذف `className="dark"` من `<html>` (يبقى `suppressHydrationWarning`).
- `viewport.themeColor` يصير مصفوفة: فاتح `#f6f5fa` عند `(prefers-color-scheme: light)`، وداكن `#0d0e14` عند `(prefers-color-scheme: dark)`.
- حوّل `theme-toggle.tsx` إلى قائمة منسدلة (من `ui/dropdown-menu`) بثلاثة خيارات: **تلقائي** (أيقونة Monitor) · **فاتح** (Sun) · **داكن** (Moon)، يُعلَّم الحالي بـ✓، الزر `size-11`، و`aria-label` عربي. احتفظ بحارس `mounted` لتفادي عدم تطابق الـhydration.
- `Toaster` يبقى `theme="system"`.
- **اختبر كل صفحة في الوضعين** (لقطتان لكل صفحة). أي عنصر غير مقروء في الفاتح = خطأ تصلحه.

## 6) الخطوط والأحجام

- لا `px` في أحجام النص: استعمل أصناف Tailwind (rem). أقل حجم نص 12px (`text-xs`). **استبدل كل `text-[11px]` و`text-[10px]`** بـ`text-xs`.
- سلّم الأحجام: عنوان الصفحة `text-2xl sm:text-3xl font-bold` · عنوان القسم `text-xl font-bold` · عنوان البطاقة `text-base font-semibold` · الرقم الكبير في المؤشر `num text-2xl sm:text-3xl font-semibold` · النص الثانوي `text-sm text-muted-foreground` · الملصقات `text-xs`.
- ارتفاع السطر: `leading-relaxed` للفقرات العربية الطويلة، و`leading-snug` للعناوين.
- الأرقام والرموز (BTC، %، $) دائماً داخل `.num` (لاتينية، LTR، معزولة). لا أرقام عربية-هندية في العرض.
- **اختياري بعد اكتمال كل شيء:** إعداد «حجم الخط» (صغير 15px / عادي 16px / كبير 18px على `html`) داخل قائمة الثيم، يُحفظ في `cryptoscope:ui:v1` ويطبَّق فوراً. لأن كل الأحجام rem فسيكبّر كل شيء.

## 7) مواصفات المكوّنات (المرحلة 3)

### 7.1 `SectionTitle` (`common/section-title.tsx`)
أضف خاصية `concept?: Concept` (الافتراضي `"macro"`). صندوق الأيقونة يصير `ConceptIcon size="sm"` بدل الأخضر الثابت. أبقِ بقية الخصائص كما هي.

### 7.2 `StatCard` (`common/stat-card.tsx`)
أضف `concept?: Concept`. الشكل المطلوب:
```
┌───────────────────────────────┐
│ [■أيقونة ملوّنة]  العنوان   ‹ │  ← الأيقونة داخل ConceptIcon md
│                               │
│  $1.8T                        │  ← num text-2xl sm:text-3xl
│  ▲ +2.00%  (شارة ChangeBadge) │  ← أخضر/أحمر حسب الإشارة فقط
│  الآن · CoinGecko             │  ← text-xs muted
└───────────────────────────────┘
```
- خلفية البطاقة `bg-card` مع تظليل خفيف من لون المفهوم: `bg-gradient-to-br from-{concept}/[0.06] to-transparent`، وإطار `border-{concept}/30` (استعمل `CONCEPT[concept].border`).
- `tone` يبقى لتلوين **قيمة** الرقم فقط عند الصعود/الهبوط؛ بدونه الرقم بلون `foreground`.
- عند وجود `href`: `hover:-translate-y-0.5 hover:shadow-md transition` (تُلغى عند `prefers-reduced-motion`).
- ربط البطاقات الحالية على لوحة السوق: إجمالي القيمة السوقية → `macro` · تغير 24س → `positive` أو `negative` حسب الإشارة · BTC.D → `structure` · USDT.D → `risk` · حجم التداول → `liquidity` · الخوف والطمع → `prediction`.

### 7.3 `Badge` (`ui/badge.tsx`)
أضف أنواعاً بنفس نمط `positive`: `macro` `liquidity` `technical` `structure` `prediction` `risk` `opportunity` (مثل `border-X/40 bg-X/10 text-X`). أبقِ `warning` و`info` كما هي (صارت مرادفة).

### 7.4 `Button` (`ui/button.tsx`)
- كل الأحجام ≥ 44px: `default: "h-11 px-5"` · `sm: "h-11 px-4"` · `lg: "h-12 px-7"` · `icon: "size-11"`.
- `default` يصير تدرجاً خفيفاً بتوهج هادئ: `bg-gradient-to-b from-primary to-primary/85 shadow-sm hover:shadow-md hover:brightness-105 active:translate-y-px`.
- `secondary` و`outline` و`ghost` تبقى؛ أضف `rounded-lg` وانتقالاً `transition duration-150`.
- أي `<button>` أو `<a>` تفاعلي خارج `Button` (مثل `.analysis-scope`) يضمن `min-h-11 min-w-11`.

### 7.5 التنقل (`layout/site-header.tsx`)
- لكل رابط لون مفهومه على **الأيقونة فقط**: الرئيسية `macro` · تحليل السوق `technical` · تقارير الأصول `structure` · الرسوم `liquidity` · الأدوات `opportunity` · المفضلة `prediction` · التنبيهات `risk`.
- الرابط الحالي: خلفية `CONCEPT[x].soft` + حد جانبي `border-s-2` بلون المفهوم + نص `font-semibold`. غير الحالي: `text-muted-foreground hover:bg-accent`.
- الأيقونات `size-5`، الارتفاع `min-h-11`.

### 7.6 الغلاف `MarketCover` (المرحلة 4)
- انقل كل ألوان `.market-cover*` إلى متغيرات مثل `--cover-from` و`--cover-via` و`--cover-bg` و`--cover-border` و`--cover-text` و`--cover-muted` و`--cover-btn-bg` و`--cover-btn-fg` معرَّفة في أول `globals.css`، واستبدل بها كل hex. **الغلاف يبقى داكناً في الوضعين** (قرار تصميمي: بطل داكن ثابت).
- أضف `data-tone` للغلاف: `home` (الحالي) · `analysis` (تركوازي→نيلي) · `reports` (بنفسجي→وردي). كل واحد يغيّر متغيرات الغلاف فقط. مرّر `tone` كخاصية اختيارية (الافتراضي `home`).
- نصوص الغلاف تحافظ على تباين ≥ 4.5 مع خلفيتها (تحقّق بالسكربت أو يدوياً).

### 7.7 أزرار نطاق التحليل (`.analysis-scope` في `globals.css`)
- لكل نطاق لون: تحليل السوق `macro` · عملة `technical` · السيولة `liquidity` · أفضل الفرص `opportunity` · أسواق التنبؤ `prediction`. الأيقونة تأخذ لون النطاق دائماً، والمحدَّد (`aria-pressed=true`) خلفيته `soft` وإطاره بلون النطاق.
- الحد الأدنى للارتفاع `min-height: 4.5rem` على الجوال، وعمودان ثم عمود واحد تحت 360px.

### 7.8 الجداول (`reports/indicator-table.tsx` و`ui/table.tsx` وجداول الأدوات)
- عرض ≥ 640px: جدول عادي برأس ثابت `sticky top-0 bg-card`.
- عرض < 640px: كل صف يتحول إلى **بطاقة** (العنوان + القيمة + الشارة). إن تعذّر لتعقيد الجدول فأبقِه داخل `.scroll-x` مع تلميح ظل على الحافة، ودوّن ذلك في الـPR.
- ألوان الشارات الحالية (إيجابي/سلبي/محايد) تبقى بالأنواع الدلالية.

### 7.9 الحالات الثلاث (`common/states.tsx`)
- التحميل: `Skeleton` بنفس أبعاد المحتوى (لا قفزة تخطيط).
- الفراغ: أيقونة في `ConceptIcon lg` + جملة عربية + إجراء واحد.
- الخطأ: `alert` بلون `negative` + زر «إعادة المحاولة». لا تُظهر أخطاء تقنية خاماً.

### 7.10 النماذج (`auth/*` و`generate-report-dialog.tsx` و`risk-calculator.tsx`)
- الحقول `h-11`، التسمية فوق الحقل، رسالة الخطأ تحته بـ`text-negative text-sm` مع أيقونة، وحالة التركيز `ring-2 ring-ring`.
- حقول الأرقام تقبل الأرقام العربية-الهندية و«٫» وتحوّلها داخلياً (إن لم تكن كذلك فسجّلها ملاحظة في الـPR ولا تغيّر المنطق).
- زر الإرسال يُعطَّل أثناء الإرسال ويعرض دوّاراً.

## 8) ما يتغير في كل صفحة (المرحلة 5)

| الصفحة | المطلوب |
|---|---|
| `/` لوحة السوق | غلاف `home` · «حالة السوق الحالية»: أربع بطاقات صغيرة كل واحدة بمفهومها (اتجاه `technical`، سيولة `liquidity`، مخاطرة `risk`، مرحلة `structure`) · مخطط توزيع القيمة بلوحة `useChartPalette` · شبكة المؤشرات العامة: 3 أعمدة على الكمبيوتر، 2 على اللوحي، 1 تحت 400px، بحسب ربط 7.2 |
| `/intelligence` | غلاف `analysis` · أزرار النطاقات 7.7 · أرشيف التحليل بحالة فراغ جميلة · داخل التقرير: كل قسم بشريط جانبي ملوّن حسب مفهومه (الماكرو والسيولة ثم بنية السوق والتحليل الفني ثم أسواق التنبؤ…) وفهرس الأقسام الذي يظهر بلون كل قسم |
| `/reports` | غلاف `reports` مضغوط · بطاقات التقارير بشريط لون الإشارة (صعود/هبوط/محايد) · فلاتر بشارات قابلة للنقر بارتفاع 44 |
| `/reports/[symbol]` | رأس بالرمز والسعر الكبير · `overall-result` و`score-gauge` بألوان اللوحة · أقسام التقرير حسب الجدول: النتيجة العامة `macro` · الاتجاه `technical` · الزخم `opportunity` · الحجم والسيولة `liquidity` · السوق العام `structure` · المخاطر `risk` · السيناريوهات `prediction` · المستويات `technical` · الملخص `macro`. أي قسم غير مذكور: اختر أقرب مفهوم وبرّره في الـPR |
| `/reports/[symbol]/print` | لا تغيير في البنية. تأكد أن الطباعة فاتحة وبلا ظلال، وأن الألوان تُطبع (`print-color-adjust: exact` للشارات) |
| `/charts` | أزرار المؤشرات بألوان خطوطها الفعلية على الرسم (عبر `useChartPalette`) · لوحة الأدوات تلتف على الجوال |
| `/tools` | بطاقات الأدوات بلون `opportunity` للأيقونة، وفئة كل أداة بشارة · `market-clock` و`risk-calculator` بنفس لغة البطاقات |
| `/watchlist` و`/alerts` | `prediction` للمفضلة و`risk` للتنبيهات · حالة فراغ ودّية |
| `/login` وبقية المصادقة | بطاقة مركزية بتدرج خفيف خلف الخلفية، شعار فوقها، أزرار 44px، تلوين قوة كلمة المرور بالمفاهيم (أحمر→كهرماني→أخضر) |
| `/about` `error` `not-found` | نفس لغة الحالات في 7.9 |
| التذييل | أسطر أنظف، التنبيه القانوني بـ`text-xs muted` ويبقى ظاهراً |

## 9) التجاوب والأبعاد (قاعدة لا استثناء فيها)

المقاسات الإلزامية للاختبار: **320×640** · **390×844** · **844×390** (هاتف أفقي) · **768×1024** (لوحي عمودي) · **1024×768** (لوحي أفقي) · **1440×900**.

1. **لا تمرير أفقي للصفحة** في أي مقاس (`document.documentElement.scrollWidth <= innerWidth`). التمرير الداخلي مسموح فقط في `.scroll-x` للجداول والرسوم العريضة.
2. اللوحي عمودي = تخطيط الجوال مكبّراً (شبكة بعمودين كحد أقصى). اللوحي أفقي = عمودان بجانب الشريط الجانبي. الكمبيوتر = 3 أعمدة أو أكثر.
3. تدوير الشاشة **لا يمسح الحالة**: النطاق المحدد في `/intelligence`، الفلاتر في `/reports`، حقول الحاسبة، تبويبات `/charts`. اختبر ذلك فعلاً.
4. كل هدف لمس ≥ 44×44px (أو مساحة ضغط بهذا الحجم عبر padding).
5. لا `100vh` للأغطية الكاملة؛ استعمل `dvh`. لا عناصر بعرض ثابت بالبكسل أكبر من 280px.
6. مسافات: استعمل سلّم Tailwind (`gap-3 gap-4 gap-6`، `p-4 sm:p-5 lg:p-6`) ولا قيماً عشوائية.
7. النص الطويل يلتف (`break-words`)، والكلمات اللاتينية الطويلة (أسماء أصول، روابط) `break-all` عند الحاجة.

## 10) الحركة وسهولة الوصول

- انتقالات 150–200ms فقط (لون، ظل، تحويل خفيف). لا حركة تلقائية مستمرة.
- `@media (prefers-reduced-motion: reduce)`: ألغِ `transition` و`transform` و`animate-*` في الأصناف الجديدة.
- حلقة التركيز `:focus-visible` تبقى ظاهرة دائماً.
- كل أيقونة معنوية لها نص بديل أو `aria-label` عربي؛ الزخرفية `aria-hidden`.
- رابط «انتقل إلى المحتوى» يبقى.

## 11) لوحة ألوان الرسوم (المرحلة 6)

أنشئ `src/hooks/use-chart-palette.ts`:

```ts
"use client";
import { useTheme } from "next-themes";
import { useMemo } from "react";

const NAMES = ["macro", "liquidity", "technical", "structure", "prediction", "risk", "opportunity", "positive", "negative"] as const;
type Palette = Record<(typeof NAMES)[number], string> & { grid: string; text: string };

const FALLBACK: Palette = {
  macro: "#a39dff", liquidity: "#38bdf8", technical: "#2dd4bf", structure: "#c58df0", prediction: "#f58bb8",
  risk: "#f5a524", opportunity: "#a3d63f", positive: "#34d399", negative: "#f87171", grid: "#2a2c3a", text: "#c9cbe0",
};

/** يقرأ ألوان المفاهيم الفعلية من CSS ويتحدّث عند تبديل الثيم (للرسوم التي لا تفهم var()). */
export function useChartPalette(): Palette {
  const { resolvedTheme } = useTheme();
  return useMemo(() => {
    if (typeof document === "undefined") return FALLBACK;
    const cs = getComputedStyle(document.documentElement);
    const read = (n: string) => `hsl(${cs.getPropertyValue(n).trim()})`;
    const out = { ...FALLBACK } as Palette;
    for (const n of NAMES) out[n] = read(`--c-${n}`);
    out.grid = read("--border");
    out.text = read("--muted-foreground");
    return out;
  }, [resolvedTheme]);
}
```

- استبدل كل hex في `chart-workspace.tsx` و`report-price-chart.tsx` و`score-gauge.tsx` و`dashboard-view.tsx` و`login-form.tsx` بقيم من اللوحة. خطوط المؤشرات: EMA20 `liquidity` · EMA50 `risk` · EMA200 `structure` · SMA20 `prediction` · SMA50 `opportunity` · Bollinger `text` · دعم/مقاومة `positive`/`negative` · المقارنة بالترتيب `positive` `liquidity` `risk` `structure` `prediction`.
- شبكة الرسم وخلفيته من `grid` و`text`، وتتحدث عند تبديل الثيم.
- مؤشر الخوف والطمع (`score-gauge`): تدرج من `negative` عبر `risk` إلى `positive` بحسب القيمة، مع نص القيمة بجانبه (لا لون وحده).

## 12) خطة التنفيذ (فرع واحد، commit لكل مرحلة، وكل commit ينجح فيه lint وtypecheck وtest)

| المرحلة | العمل | التحقق قبل الانتقال |
|---|---|---|
| 0 | قبل أي تعديل: لقطات «قبل» لكل الصفحات بالمقاسات والوضعين (القسم 13). أضف `AGENTS.md` و`scripts/check-contrast.mjs` | اللقطات محفوظة |
| 1 | القسمان 4.2 و4.3 و`concepts.ts` و`concept-icon.tsx` | `node scripts/check-contrast.mjs` ✓ + `npm run typecheck` |
| 2 | القسم 5 (الأوضاع) | الصفحات تعمل في تلقائي/فاتح/داكن بلا وميض أخطاء |
| 3 | القسم 7.1–7.5 و7.8–7.10 | لا نص أقل من 12px، لا هدف لمس < 44 |
| 4 | القسم 7.6 و7.7 (الغلاف والنطاقات) | الغلاف سليم على 320 و1440 |
| 5 | القسم 8 صفحة صفحة | لقطات كل صفحة تُراجع بصرياً |
| 6 | القسم 11 (الرسوم) | لا hex متبقٍ: `grep -rnE '#[0-9a-fA-F]{6}' src --include=*.tsx --include=*.ts` لا يُرجع إلا ملفي PDF |
| 7 | الاختبار الكامل (القسم 13) + `docs/DESIGN.md` + رفع `version` في `package.json` درجة minor + سطر «ما الجديد» في `HANDOFF.md` | كل بنود القسم 14 |

## 13) الاختبار والتحقق (إلزامي قبل التسليم)

**أوامر:**
```bash
npm ci
npm run lint && npm run typecheck && npm test
node scripts/check-contrast.mjs
NEXT_PUBLIC_BASE_PATH="" npm run build:pages    # يبني النسخة الثابتة في out/
```

**الفحص البصري** — أنشئ `scripts/visual-check.mjs` (يبقى في المستودع للاستعمال المتكرر) يستعمل `playwright-core` وChromium (`MARKET_CHROMIUM_PATH` أو `/usr/bin/chromium`)، ويخدم `out/` بخادم ساكن بسيط، ويعترض طلبات المصادر الخارجية (CoinGecko وalternative.me وBinance وFRED…) بردود JSON ثابتة (لا بيانات مزيفة تُعرض على أنها حقيقية؛ إن تعذّر تثبيت شاشة فاذكر ذلك صراحة). لكل صفحة × كل مقاس في القسم 9 × الوضعين (فاتح/داكن) يفعل:
1. يلتقط لقطة كاملة الصفحة.
2. يتحقق `scrollWidth <= innerWidth` ويفشل إن زاد.
3. يجمع كل العناصر التفاعلية (`a[href], button, [role=button], input, select, textarea`) ويسجّل التي مساحتها أقل من 44×44 (يستثني الروابط داخل الفقرات والعناصر المخفية).
4. يسجّل أخطاء الـconsole والـpageerror.
5. يختبر التدوير 390×844 ← 844×390 على `/intelligence` و`/reports` والحاسبة في `/tools` ويتأكد من بقاء الحالة.
6. يكتب في حقل البحث وحقول الحاسبة **حرفاً حرفاً** (`type` مع `delay`) ويتأكد أن المؤشر لا يفقد التركيز وأن الحقل لا يُمسح.

**اللقطات:** حدّث `docs/previews/*.webp` الثلاث الحالية وأضف لقطات الصفحات الجديدة (webp، كل ملف < 120KB). ضع جدول «قبل/بعد» في وصف الـPR.

**راجع اللقطات بعينك** (افتحها): لا نص مقطوع، لا تداخل، لا فراغات غريبة، الألوان متسقة مع القسم 4، والأخضر/الأحمر للاتجاه فقط.

## 14) تعريف «تم» (لا تُسلّم قبل أن تنطبق كلها)

- [ ] `npm run lint` و`typecheck` و`test` و`build:pages` تنجح.
- [ ] `node scripts/check-contrast.mjs` يطبع «كل الفحوص نجحت».
- [ ] لا hex في `src` خارج ملفي PDF، ولا `ml-` `mr-` `pl-` `pr-` `text-left` `text-right` جديدة.
- [ ] لا `truncate` ولا `text-ellipsis` بدون «عرض المزيد».
- [ ] لا نص أقل من 12px، ولا هدف لمس أقل من 44px.
- [ ] لا تمرير أفقي للصفحة في المقاسات الستة × الوضعين.
- [ ] الثيم الثلاثي يعمل ويُحفظ، والطباعة فاتحة.
- [ ] تدوير الشاشة يحفظ الحالة، والكتابة حرفاً حرفاً سليمة.
- [ ] لم يُمسّ أي ملف من القسم 2 (بند 1)، ومفاتيح التخزين المحلي كما هي.
- [ ] كل لون مفهوم مطابق للجدول 4.1، والأخضر والأحمر للصعود والهبوط فقط.
- [ ] `docs/DESIGN.md` يشرح المفاهيم والألوان والمكوّنات، و`version` مرفوع، و`HANDOFF.md` فيه «ما الجديد».

## 15) قالب وصف الـPR (انسخه واملأه بالعربية)

```
## ما تغيّر
(قائمة قصيرة بالمراحل)

## قبل / بعد
| الصفحة | قبل | بعد |
|---|---|---|

## نتائج التحقق
- lint / typecheck / test / build:pages: ✓
- check-contrast: ✓ (72 فحصاً)
- لا تمرير أفقي: ✓ (6 مقاسات × وضعان)
- أهداف اللمس < 44px: 0
- مخالفات متبقية ومبرّراتها: …

## قرارات اتخذتُها لأن الدليل لم يحدّدها
(كل قرار + سبب + البديل)

## أسئلة للمالك (الأفضل أولاً)
1. …
```
