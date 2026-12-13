import { OwnerShell } from "@/components/owner-shell";
import { NotificationCenter } from "@/components/notification-center";
import { NotificationPermission } from "@/components/notification-permission";
export default function Notifications() {
  return (
    <OwnerShell title="Notifications">
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <p className="text-xs text-[#718078]">Workspace / Notifications</p>
          <h2 className="mt-1 text-2xl font-extrabold">Updates and alerts</h2>
        </div>
        <NotificationPermission />
        <NotificationCenter />
      </div>
    </OwnerShell>
  );
}
