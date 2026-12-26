"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Activity, BellRing, BookOpen, ChartCandlestick, DatabaseBackup, History, Home, Menu, SlidersHorizontal, Star, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { STATIC_MODE } from "@/lib/static-mode";

import { CONCEPT } from "@/lib/concepts";

const NAV = [
  { concept: "macro", icon: Home, href: "/", label: "الرئيسية" },
  { concept: "technical", icon: Activity, href: "/intelligence", label: "تحليل السوق" },
  { concept: "structure", icon: BookOpen, href: "/reports", label: "تقارير الأصول" },
  { concept: "liquidity", icon: ChartCandlestick, href: "/charts", label: "الرسوم البيانية" },
  { concept: "opportunity", icon: SlidersHorizontal, href: "/tools", label: "الأدوات" },
  { concept: "prediction", icon: Star, href: "/watchlist", label: "المفضلة" },
  { concept: "macro", icon: Wallet, href: "/portfolio", label: "المحفظة" },
  { concept: "risk", icon: BellRing, href: "/alerts", label: "التنبيهات" },
  { concept: "structure", icon: History, href: "/track-record", label: "سجل الأداء" },
  { concept: "liquidity", icon: DatabaseBackup, href: "/data", label: "البيانات والنسخ" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const drawer = dialog.current;
    if (!drawer) return;
    if (open) drawer.showModal();
    else drawer.close();
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open]);

  const links = NAV.map(({ href, label, concept, icon: Icon }) => (
    <Link key={href} href={href} prefetch={false} onClick={() => setOpen(false)}
      aria-current={isActive(href) ? "page" : undefined}
      className={cn("flex min-h-11 items-center gap-3 rounded-xl border-s-2 px-4 text-sm",
        isActive(href) ? cn(CONCEPT[concept].soft, CONCEPT[concept].bar, "font-semibold") : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground")}>
      <Icon className={cn("size-5 shrink-0", CONCEPT[concept].text)} aria-hidden="true" />{label}
    </Link>
  ));
  return <header className="no-print sticky top-0 z-40 border-b bg-card lg:fixed lg:inset-y-0 lg:start-0 lg:flex lg:w-56 lg:flex-col lg:border-b-0 lg:border-e">
    <div className="flex h-14 items-center justify-between gap-2 px-4 lg:h-24 lg:border-b lg:px-6">
      <Button ref={menuButton} variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="القائمة" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(true)}><Menu /></Button>
      <Logo current={pathname === "/"} onNavigate={() => setOpen(false)} />
      <div className="lg:hidden"><ThemeToggle /></div>
    </div>
    <nav aria-label="التنقل الرئيسي" className="hidden min-h-0 space-y-1 overflow-y-auto p-3 lg:block">{links}</nav>
    <div className="mt-auto hidden items-center justify-between gap-2 border-t p-3 lg:flex"><ThemeToggle />{!STATIC_MODE && <UserMenu />}</div>
    <dialog ref={dialog} id="mobile-nav" aria-label="القائمة" onCancel={() => setOpen(false)} onClose={() => { setOpen(false); menuButton.current?.focus(); }}
      onClick={(event) => {
        if (event.target === dialog.current && event.clientX < dialog.current.getBoundingClientRect().left) setOpen(false);
      }}
      className="fixed inset-y-0 start-0 end-auto m-0 h-dvh max-h-none w-72 max-w-[88vw] border-e bg-card p-4 text-foreground backdrop:bg-black/50">
      <div className="mb-4 flex items-center justify-between border-b pb-3"><strong>القائمة</strong>
        <Button variant="ghost" size="icon" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}><X /></Button></div>
      <nav className="space-y-1" aria-label="التنقل على الهاتف">{links}</nav>
      {!STATIC_MODE && open && <div className="mt-4 border-t pt-4"><UserMenu container={dialog.current} onNavigate={() => setOpen(false)} /></div>}
    </dialog>
  </header>;
}
