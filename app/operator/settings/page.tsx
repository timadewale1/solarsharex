import { OperatorShell } from "@/components/operator-shell";
import { WorkspaceSettingsForm } from "@/components/workspace-settings-form";
import { WorkspaceProfileForm } from "@/components/workspace-profile-form";
export default function OperatorSettings() {
  return (
    <OperatorShell title="Settings" eyebrow="Operator preferences">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Settings</p>
          <h2 className="mt-1 text-2xl font-extrabold">Operator settings</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Control availability and notification preferences.
          </p>
        </div>
        <WorkspaceSettingsForm role="operator" />
        <div id="verification">
          <WorkspaceProfileForm title="Operator" showExperience />
        </div>
      </div>
    </OperatorShell>
  );
}
