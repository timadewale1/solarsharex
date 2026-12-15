"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { generateAssignmentAgreementPdf } from "@/lib/booking-actions";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getDemoAgreement } from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function AgreementDetails() {
  const { agreementId } = useParams<{ agreementId: string }>();
  const { demoMode } = useAdminDemo();
  const [a, setA] = useState<any>(null);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    if (demoMode) {
      setA(getDemoAgreement(agreementId));
      return;
    }
    setA(null);
    return onSnapshot(
      doc(getFirebaseFirestore(), "assignmentAgreements", agreementId),
      (s) => setA(s.exists() ? { id: s.id, ...s.data() } : null),
      snapshotErrorHandler(
        'app/admin/agreements/[agreementId]/page.tsx doc(getFirebaseFirestore(), "assignmentAgreements", agreementId)',
      ),
    );
  }, [agreementId, demoMode]);
  async function downloadAgreement() {
    try {
      setDownloadError("");
      const result = await generateAssignmentAgreementPdf(agreementId);
      window.location.assign(result.downloadUrl);
    } catch {
      setDownloadError("The agreement PDF could not be generated or downloaded.");
    }
  }
  if (!a)
    return (
      <AppShell>
        <main className="py-8">
          <p className="text-sm text-[var(--muted)]">Agreement not found or still loading.</p>
        </main>
      </AppShell>
    );
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/agreements" />
        <section className="border border-[var(--line)] bg-white p-6">
          <h1 className="text-2xl font-extrabold">Agreement {a.id}</h1>
          <p className="mt-1 capitalize text-sm text-[var(--muted)]">{a.status || "draft"}</p>
          {downloadError && (
            <p role="status" className="mt-4 bg-red-50 p-3 text-xs text-red-800">
              {downloadError}
            </p>
          )}
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {[
              ["Equipment", a.equipmentId],
              ["Owner", a.ownerId],
              ["Operator", a.operatorId],
              ["Operator share", a.operatorSharePercent ? `${a.operatorSharePercent}%` : "—"],
              ["Owner signed", a.ownerSignedAt ? "Signed" : "Pending"],
              ["Operator signed", a.operatorSignedAt ? "Signed" : "Pending"],
            ].map(([l, v]) => (
              <div className="rounded-lg bg-[#f6f8f4] p-4" key={l}>
                <p className="text-[10px] uppercase text-[var(--muted)]">{l}</p>
                <p className="mt-2 text-sm font-bold">
                  {v && l === "Equipment" ? (
                    <Link href={`/admin/equipment/${v}`} className="text-[var(--brand)]">
                      {v}
                    </Link>
                  ) : v && l === "Owner" ? (
                    <Link href={`/admin/users/${v}`} className="text-[var(--brand)]">
                      {v}
                    </Link>
                  ) : v && l === "Operator" ? (
                    <Link href={`/admin/users/${v}`} className="text-[var(--brand)]">
                      {v}
                    </Link>
                  ) : (
                    v || "—"
                  )}
                </p>
              </div>
            ))}
          </div>
          <PendingActionButton
            type="button"
            onClick={downloadAgreement}
            pendingLabel="Preparing PDF…"
            className="mt-6 bg-[#2d8242] px-4 py-2.5 text-xs font-bold text-white"
          >
            Download agreement PDF
          </PendingActionButton>
        </section>
      </main>
    </AppShell>
  );
}
