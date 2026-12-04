import Image from "next/image";
import type { ReactNode } from "react";
import ring from "@/assets/scope-ring.webp";

export function MarketCover({ title, description, tone = "home", children }: { title: string; description: string; tone?: "home" | "analysis" | "reports"; children: ReactNode }) {
  return <header data-tone={tone} className="market-cover no-print">
    <div className="market-cover-art" aria-hidden="true">
      <Image src={ring} alt="" sizes="(max-width: 640px) 65vw, 46vw" priority unoptimized />
    </div>
    <div className="market-cover-copy">
      <h1>{title}</h1>
      <p>{description}</p>
      <div className="market-cover-actions">{children}</div>
    </div>
  </header>;
}
