import { BookingShell } from "@/components/booking-shell";
import { WorkspaceSettingsForm } from "@/components/workspace-settings-form";
import { WorkspaceProfileForm } from "@/components/workspace-profile-form";
export default function Settings() {
  return (
    <BookingShell title="Settings">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold">Desk settings</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Manage your community desk notification preferences.
          </p>
        </div>
        <WorkspaceSettingsForm role="booking_agent" />
        <div id="verification">
          <WorkspaceProfileForm title="Booking agent" />
        </div>
      </div>
    </BookingShell>
  );
}
