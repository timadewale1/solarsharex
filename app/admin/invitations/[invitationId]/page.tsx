"use client";

import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

export default function AdminInvitationDetails() {
  const { invitationId } = useParams<{ invitationId: string }>();
  const { demoMode } = useAdminDemo();
  const [invitation, setInvitation] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (demoMode || !invitationId) {
      setInvitation(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "operatorInvitations", invitationId),
      (snapshot) => setInvitation(snapshot.exists() ? snapshot.data() : null),
      snapshotErrorHandler(
        'app/admin/invitations/[invitationId]/page.tsx doc(getFirebaseFirestore(), "operatorInvitations", invitationId)',
      ),
    );
  }, [demoMode, invitationId]);

  const fields: Array<[string, unknown]> = invitation
    ? [
        ["Status", invitation.status],
        ["Invitation type", invitation.external ? "External" : "Platform"],
        ["Operator email", invitation.operatorEmail],
        ["Operator name", invitation.operatorName],
        ["Equipment", invitation.equipmentId],
        [
          "Created",
          (invitation.createdAt as { toDate?: () => Date } | undefined)
            ?.toDate?.()
            .toLocaleString(),
        ],
      ]
    : [];
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5">
        <AdminBackButton fallback="/admin/invitations" />
        {!invitation ? (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
            {demoMode ? "Invitation details are hidden in demo mode." : "Invitation not found."}
          </section>
        ) : (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
              Operator invitation
            </p>
            <h1 className="mt-2 break-all text-2xl font-extrabold">{invitationId}</h1>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {fields.map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[#f6f8f4] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                  <p className="mt-2 text-sm font-bold">{String(value || "—")}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-4 text-xs font-bold">
              {typeof invitation.ownerId === "string" && (
                <Link href={`/admin/users/${invitation.ownerId}`} className="text-[#28743b]">
                  Open owner profile →
                </Link>
              )}
              {typeof invitation.operatorId === "string" && (
                <Link href={`/admin/users/${invitation.operatorId}`} className="text-[#28743b]">
                  Open operator profile →
                </Link>
              )}
              {typeof invitation.equipmentId === "string" && (
                <Link
                  href={`/admin/equipment/${invitation.equipmentId}`}
                  className="text-[#28743b]"
                >
                  Open equipment →
                </Link>
              )}
              {typeof invitation.agreementId === "string" && (
                <Link
                  href={`/admin/agreements/${invitation.agreementId}`}
                  className="text-[#28743b]"
                >
                  Open agreement →
                </Link>
              )}
            </div>
          </section>
        )}
      </main>
    </AppShell>
  );
}
