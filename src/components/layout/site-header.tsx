"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { STATIC_MODE } from "@/lib/static-mode";

const NAV = [
  { href: "/intelligence", label: "تحليل السوق" },
  { href: "/reports", label: "تقارير الأصول" },
  { href: "/charts", label: "الرسوم البيانية" },
  { href: "/tools", label: "الأدوات" },
  { href: "/watchlist", label: "المفضلة" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <header className="no-print sticky top-0 z-40 border-b bg-background" onKeyDown={(event) => {
      if (event.key !== "Escape" || !open || event.defaultPrevented) return;
      setOpen(false);
      menuButton.current?.focus();
    }}>
      <div className="container flex h-14 items-center gap-4">
        <Logo current={pathname === "/"} onNavigate={() => setOpen(false)} />
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="التنقل الرئيسي">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              prefetch={false}
              className={cn(
                "rounded-md px-3 py-2 text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                isActive(n.href) ? "bg-accent font-medium text-foreground" : "text-muted-foreground",
              )}
              aria-current={isActive(n.href) ? "page" : undefined}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1 lg:ms-0">
          <ThemeToggle />
          {!STATIC_MODE && (
            <div className="hidden sm:block">
              <UserMenu />
            </div>
          )}
          <Button ref={menuButton} variant="ghost" size="icon" className="size-11 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="القائمة" aria-expanded={open} aria-controls="mobile-nav">
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
        <nav id="mobile-nav" hidden={!open} className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t lg:hidden" aria-label="التنقل على الهاتف">
          <div className="container flex flex-col gap-1 py-3">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                prefetch={false}
                onClick={() => setOpen(false)}
                aria-current={isActive(n.href) ? "page" : undefined}
                className={cn("flex min-h-11 items-center rounded-md px-3 text-sm", isActive(n.href) ? "bg-accent font-medium" : "text-muted-foreground")}
              >
                {n.label}
              </Link>
            ))}
            {open && !STATIC_MODE && (
              <div className="pt-2 sm:hidden">
                <UserMenu onNavigate={() => setOpen(false)} />
              </div>
            )}
          </div>
        </nav>
    </header>
  );
}
