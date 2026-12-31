import type { Metadata } from "next";
import { DataView } from "@/components/data/data-view";

export const metadata: Metadata = { title: "البيانات والنسخ الاحتياطي", description: "حالة مصادر البيانات الآن، ونسخة احتياطية من تقاريرك ومحفظتك وتنبيهاتك." };

export default function DataPage() {
  return <DataView />;
}
