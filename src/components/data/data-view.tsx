import { BackupPanel } from "./backup-panel";
import { SourceHealth } from "./source-health";

export function DataView() {
  return (
    <div className="space-y-8">
      <div className="workspace-heading" data-area="liquidity">
        <h1 className="font-bold">البيانات والنسخ الاحتياطي</h1>
        <p className="text-sm text-muted-foreground">تأكد أن المصادر تعمل الآن، واحفظ نسخة من بياناتك.</p>
      </div>
      <SourceHealth />
      <BackupPanel />
    </div>
  );
}
