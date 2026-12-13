import { OwnerShell } from "@/components/owner-shell";
import { WorkspaceSettingsForm } from "@/components/workspace-settings-form";
import { WorkspaceProfileForm } from "@/components/workspace-profile-form";
export default function SettingsPage() {
  return (
    <OwnerShell title="Settings" eyebrow="Workspace preferences">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Settings</p>
          <h2 className="mt-1 text-2xl font-extrabold">Workspace settings</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Save your notification and assignment availability preferences.
          </p>
        </div>
        <WorkspaceSettingsForm role="asset_owner" />
        <div id="verification">
          <WorkspaceProfileForm title="Owner" showExperience={false} />
        </div>
      </div>
    </OwnerShell>
  );
}
