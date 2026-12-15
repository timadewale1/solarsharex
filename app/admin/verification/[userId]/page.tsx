"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { reviewOnboarding } from "@/lib/booking-actions";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getDemoUser } from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function VerificationReview() {
  const { userId } = useParams<{ userId: string }>();
  const { demoMode } = useAdminDemo();
  const [user, setUser] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [fieldReasons, setFieldReasons] = useState<Record<string, string>>({});
  useEffect(() => {
    if (demoMode) {
      setUser(getDemoUser(userId));
      return;
    }
    setUser(null);
    return onSnapshot(
      doc(getFirebaseFirestore(), "users", userId),
      (s) => setUser(s.exists() ? { id: s.id, ...s.data() } : null),
      snapshotErrorHandler(
        'app/admin/verification/[userId]/page.tsx doc(getFirebaseFirestore(), "users", userId)',
      ),
    );
  }, [demoMode, userId]);
  if (!user)
    return (
      <AppShell>
        <main className="py-8">
          <p className="text-sm text-[var(--muted)]">Submission not found or still loading.</p>
        </main>
      </AppShell>
    );
  async function decide(decision: "approved" | "rejected") {
    if (demoMode) {
      setMsg("Demo preview: review actions are disabled and no changes are saved.");
      return;
    }
    const reasons = Object.fromEntries(
      Object.entries(fieldReasons)
        .map(([field, reason]) => [field, reason.trim()] as const)
        .filter(([, reason]) => reason.length > 0),
    );
    if (decision === "rejected" && !Object.keys(reasons).length) {
      setMsg("Add a correction reason beside at least one field before requesting resubmission.");
      return;
    }
    try {
      setMsg("Saving review…");
      const r = await reviewOnboarding(userId, decision, reasons);
      setMsg(`Submission ${r.status}.`);
    } catch {
      setMsg("Review could not be saved. Confirm your admin access.");
    }
  }
  const docs = [
    ["Profile image", user.profileImageUrl],
    ["Proof of address", user.proofOfAddressUrl],
    ["Government ID upload", user.governmentIdUrl],
  ];
  const reviewFields = [
    ["fullName", "Full name", user.fullName || user.displayName],
    ["phone", "Phone", user.phone],
    ["address", "Address", user.address],
    ["governmentIdType", "Government ID type", user.governmentIdType],
    ["governmentIdNumber", "Government ID number", user.governmentIdNumber],
    ["governmentIdFile", "Government ID upload", user.governmentIdUrl],
    ["proofOfAddress", "Proof of address", user.proofOfAddressUrl],
    ["profileImage", "Profile image", user.profileImageUrl],
  ];
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/verification" />
        <section className="border border-[var(--line)] bg-white p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div>
              <p className="text-xs uppercase tracking-wider text-[var(--muted)]">
                Verification submission
              </p>
              <h1 className="mt-2 text-2xl font-extrabold">
                {user.fullName || user.displayName || user.email || user.id}
              </h1>
              <p className="mt-1 text-sm capitalize text-[var(--muted)]">
                {user.role || "user"} · {user.verificationStatus || "pending"}
              </p>
              {demoMode && (
                <p className="mt-2 text-xs font-semibold text-[#8f641a]">
                  Demo preview: review actions are disabled and no changes are saved.
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <PendingActionButton
                type="button"
                disabled={demoMode}
                onClick={() => decide("approved")}
                pendingLabel="Approving…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Approve
              </PendingActionButton>
              <PendingActionButton
                type="button"
                disabled={demoMode}
                onClick={() => decide("rejected")}
                pendingLabel="Saving corrections…"
                className="rounded-lg border border-[#efcaca] px-4 py-3 text-xs font-bold text-[#b42318] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Request corrections
              </PendingActionButton>
            </div>
          </div>
          {msg && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {msg}
            </p>
          )}
          <h2 className="mt-7 font-extrabold">Identity and profile fields</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {reviewFields.map(([field, label, value]) => (
              <div className="border border-[var(--line)] bg-[#f6f8f4] p-4" key={field}>
                <p className="text-[10px] font-bold uppercase text-[var(--muted)]">{label}</p>
                <p className="mt-2 break-words text-sm font-semibold">
                  {field.endsWith("File") ||
                  field === "profileImage" ||
                  field === "proofOfAddress" ? (
                    value ? (
                      <a
                        href={String(value)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--brand)]"
                      >
                        View submitted file ↗
                      </a>
                    ) : (
                      "Not submitted"
                    )
                  ) : (
                    value || "—"
                  )}
                </p>
                <label className="mt-3 block text-[10px] font-bold text-[#5e7065]">
                  Correction reason
                  <textarea
                    value={fieldReasons[field] || ""}
                    onChange={(event) =>
                      setFieldReasons((current) => ({ ...current, [field]: event.target.value }))
                    }
                    maxLength={500}
                    rows={2}
                    placeholder="Leave blank if this field is acceptable"
                    className="mt-1 w-full border border-[#c9d8ca] bg-white p-2 text-xs font-normal"
                  />
                </label>
              </div>
            ))}
          </div>
          <h2 className="mt-7 font-extrabold">Submitted files</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {docs.map(([label, url]) => (
              <div className="border border-[var(--line)] bg-white p-4" key={label}>
                <p className="text-xs font-bold">{label}</p>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-xs font-bold text-[var(--brand)]"
                  >
                    Open document ↗
                  </a>
                ) : (
                  <p className="mt-3 text-xs text-[var(--muted)]">Not submitted</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
