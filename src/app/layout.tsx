import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-700.css";
import "@fontsource/ibm-plex-sans-arabic/latin-400.css";
import "@fontsource/ibm-plex-sans-arabic/latin-500.css";
import "@fontsource/ibm-plex-sans-arabic/latin-600.css";
import "@fontsource/ibm-plex-sans-arabic/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { MockBanner } from "@/components/layout/mock-banner";
import { isMockMode } from "@/lib/env";

export const metadata: Metadata = {
  title: { default: "CryptoScope AI — تحليل العملات الرقمية", template: "%s | CryptoScope AI" },
  description: "منصة تحليل العملات الرقمية بذكاء متعدد المؤشرات: الاتجاه، الزخم، السيولة، والمخاطر في لوحة واحدة. تحليل آلي وليس نصيحة مالية.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "rgb(246,245,250)" }, { media: "(prefers-color-scheme: dark)", color: "rgb(13,14,20)" }],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // وضع Mock يُعطَّل دائمًا في الإنتاج (البناء والتشغيل)، لذا لا يتأثر بالتوليد المسبق للصفحات
  const mock = isMockMode();
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body className="min-h-screen">
        <a href="#main-content" className="no-print sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-background focus:p-3">انتقل إلى المحتوى</a>
        <Providers>
          {mock && <MockBanner />}
          <SiteHeader />
          <div className="site-content">
          <main id="main-content" tabIndex={-1} className="container scroll-mt-20 py-5 sm:py-7">{children}</main>
          <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}
