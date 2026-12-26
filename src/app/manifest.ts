import type { MetadataRoute } from "next";
import { STATIC_MODE } from "@/lib/static-mode";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const base = STATIC_MODE ? (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "") : "";
  const icon = (size: number, purpose: "any" | "maskable") => ({ src: `${base}/icons/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return {
    id: `${base}/`,
    name: "CryptoScope AI — تحليل العملات الرقمية",
    short_name: "CryptoScope",
    description: "تحليل العملات الرقمية: الاتجاه والسيولة والمخاطر. تحليل آلي وليس نصيحة مالية.",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    lang: "ar",
    dir: "rtl",
    background_color: "rgb(20,18,35)",
    theme_color: "rgb(20,18,35)",
    icons: [icon(192, "any"), icon(512, "any"), icon(512, "maskable")],
  };
}
