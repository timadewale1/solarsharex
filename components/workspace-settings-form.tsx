"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { saveWorkspaceSettings } from "@/lib/booking-actions";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import { NotificationPermission } from "@/components/notification-permission";
import { PendingActionButton } from "@/components/pending-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function WorkspaceSettingsForm({
  role,
}: {
  role: "asset_owner" | "operator" | "booking_agent";
}) {
  const [notify, setNotify] = useState(true);
  const [available, setAvailable] = useState(true);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "users", uid, "preferences", "workspace"),
      (s) => {
        setNotify(s.data()?.notifications !== false);
        setAvailable(s.data()?.available !== false);
      },
      snapshotErrorHandler(
        'components/workspace-settings-form.tsx doc(getFirebaseFirestore(), "users", uid, "preferences", "workspace")',
      ),
    );
  }, []);
  async function save() {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) {
      setMsg("Sign in first.");
      return;
    }
    try {
      await saveWorkspaceSettings(
        role === "booking_agent" ? { notifications: notify } : { notifications: notify, available },
      );
      setMsg("Settings saved.");
    } catch (error) {
      setMsg(mapFirebaseErrorMessage(error, "callable"));
    }
  }
  return (
    <>
      <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
        <label className="flex items-center justify-between gap-4 text-sm font-bold">
          In-app notifications
          <input
            type="checkbox"
            checked={notify}
            onChange={(e) => setNotify(e.target.checked)}
            className="h-5 w-5 accent-[#2d8242]"
          />
        </label>
        {role !== "booking_agent" && (
          <label className="mt-4 flex items-center justify-between gap-4 text-sm font-bold">
            Available for new work
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
              className="h-5 w-5 accent-[#2d8242]"
            />
          </label>
        )}
        <PendingActionButton
          onClick={save}
          pendingLabel="Saving settings…"
          className="mt-5 rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
        >
          Save settings
        </PendingActionButton>
        {msg && (
          <p role="status" className="mt-3 text-xs font-semibold text-[#28743b]">
            {msg}
          </p>
        )}
      </section>
      <NotificationPermission />
    </>
  );
}
