import { OperatorShell } from "@/components/operator-shell";
import { NotificationCenter } from "@/components/notification-center";

export default function OperatorNotificationsPage() {
  return (
    <OperatorShell title="Notifications">
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <p className="text-xs text-[#718078]">Workspace / Notifications</p>
          <h2 className="mt-1 text-2xl font-extrabold">Updates and alerts</h2>
        </div>
        <NotificationCenter />
      </div>
    </OperatorShell>
  );
}
