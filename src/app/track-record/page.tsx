import type { Metadata } from "next";
import { TrackRecordView } from "@/components/track-record/track-record-view";
import { SavedOutcomes } from "@/components/track-record/saved-outcomes";
import record from "@/data/track-record.json";
import type { TrackRecord } from "@/lib/track-record/stats";

export const metadata: Metadata = { title: "سجل الأداء", description: "ماذا حدث للسعر بعد إشارات المحرك السابقة؟ اختبار تاريخي بمنهج معلن وحدود واضحة." };

export default function TrackRecordPage() {
  return (
    <div className="space-y-8">
      <TrackRecordView record={record as unknown as TrackRecord} />
      <SavedOutcomes />
    </div>
  );
}
