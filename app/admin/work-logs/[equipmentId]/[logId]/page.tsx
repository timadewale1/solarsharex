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

export default function AdminWorkLogDetails() {
  const { equipmentId, logId } = useParams<{ equipmentId: string; logId: string }>();
  const { demoMode } = useAdminDemo();
  const [log, setLog] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (demoMode || !equipmentId || !logId) {
      setLog(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "equipment", equipmentId, "workLogs", logId),
      (snapshot) => setLog(snapshot.exists() ? snapshot.data() : null),
      snapshotErrorHandler(
        'app/admin/work-logs/[equipmentId]/[logId]/page.tsx doc(getFirebaseFirestore(), "equipment", equipmentId, "workLogs", logId)',
      ),
    );
  }, [demoMode, equipmentId, logId]);
  const date = (value: unknown) =>
    (value as { toDate?: () => Date } | null)?.toDate?.().toLocaleString() || "—";
  const fields: Array<[string, unknown]> = log
    ? [
        ["Session status", log.endedAt ? "Completed" : "In progress"],
        [
          "Service type",
          log.serviceType || (log.isJobSession ? "Service job" : "Not linked to a job"),
        ],
        ["Started", date(log.startedAt)],
        ["Ended", date(log.endedAt)],
        ["Duration (minutes)", log.durationMinutes],
        ["Start location", log.startLocation],
        ["End location", log.endLocation],
        ["Work location", log.workLocation],
      ]
    : [];
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5">
        <AdminBackButton fallback="/admin/work-logs" />
        {!log ? (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
            {demoMode ? "Work log details are hidden in demo mode." : "Work log not found."}
          </section>
        ) : (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
              Equipment session
            </p>
            <h1 className="mt-2 break-all text-2xl font-extrabold">{logId}</h1>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {fields.map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[#f6f8f4] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                  <p className="mt-2 text-sm font-bold">{String(value ?? "—")}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-4 text-xs font-bold">
              <Link href={`/admin/equipment/${equipmentId}`} className="text-[#28743b]">
                Open equipment →
              </Link>
              {typeof log.ownerId === "string" && (
                <Link href={`/admin/users/${log.ownerId}`} className="text-[#28743b]">
                  Open owner profile →
                </Link>
              )}
              {typeof log.operatorId === "string" && (
                <Link href={`/admin/users/${log.operatorId}`} className="text-[#28743b]">
                  Open operator profile →
                </Link>
              )}
              {typeof log.requestId === "string" && (
                <Link href={`/admin/requests/${log.requestId}`} className="text-[#28743b]">
                  Open service request →
                </Link>
              )}
            </div>
          </section>
        )}
      </main>
    </AppShell>
  );
}
