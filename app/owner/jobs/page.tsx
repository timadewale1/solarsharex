"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { advanceServiceRequestProgress, completeServiceRequest } from "@/lib/booking-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function JobsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("claimedByOwnerId", "==", uid),
      ),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/owner/jobs/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("claimedByOwnerId", "==", uid), )',
      ),
    );
  }, []);
  const count = (statuses: string[]) => rows.filter((r) => statuses.includes(r.status)).length;
  async function complete(requestId: string) {
    setStatus("Marking work complete…");
    try {
      await completeServiceRequest(requestId);
      setStatus("Work marked complete. The booking agent can now review it.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Could not complete this job. Confirm it is owner-operated and assigned to you.",
      );
    }
  }
  async function advance(requestId: string, nextStatus: "en_route" | "in_progress") {
    setStatus(nextStatus === "en_route" ? "Updating travel status…" : "Starting work…");
    try {
      await advanceServiceRequestProgress(requestId, nextStatus);
      setStatus(nextStatus === "en_route" ? "Travel status shared." : "Work started.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update this job’s progress.");
    }
  }
  return (
    <OwnerShell title="Jobs & bookings" eyebrow="Service operations">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Jobs & bookings</p>
          <h2 className="mt-1 text-2xl font-extrabold">Jobs & bookings</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Follow work that has been assigned to your equipment.
          </p>
        </div>
        {rows.some((row) => row.status === "operator_change_requested") && (
          <Link
            href="/owner/jobs/confirm"
            className="inline-block rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
          >
            Review an operator schedule change
          </Link>
        )}
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["Upcoming", count(["confirmed", "operator_assigned"])],
            ["In progress", count(["en_route", "in_progress"])],
            ["Awaiting verification", count(["completed"])],
            ["Completed", count(["verified", "paid"])],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl border border-[#dce6dc] bg-white p-4">
              <p className="text-[10px] uppercase tracking-wider text-[#718078]">{label}</p>
              <p className="mt-2 text-2xl font-extrabold">{value}</p>
            </div>
          ))}
        </div>
        {status && (
          <p
            role="status"
            className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
          >
            {status}
          </p>
        )}
        <section className="overflow-hidden rounded-xl border border-[#dce6dc] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-[#f6f8f4] text-[10px] uppercase tracking-wider text-[#718078]">
                <tr>
                  <th className="px-5 py-3">Service request</th>
                  <th>Requested date</th>
                  <th>Equipment</th>
                  <th>Status</th>
                  <th className="px-5">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-[#edf1ed]">
                    <td className="px-5 py-4">
                      <p className="font-bold">{r.serviceType || "Farm service"}</p>
                      <p className="mt-1 text-[#718078]">{r.location || "Location pending"}</p>
                    </td>
                    <td>{r.confirmedDate || r.requestedDate || "Flexible"}</td>
                    <td>
                      {r.equipmentName || (r.equipmentId ? "Equipment assigned" : "Not assigned")}
                    </td>
                    <td className="capitalize">
                      {String(r.status || "pending").replaceAll("_", " ")}
                    </td>
                    <td className="px-5">
                      <Link href={`/owner/requests/${r.id}`} className="font-bold text-[#2d8242]">
                        View
                      </Link>
                      {r.ownerOperated === true && r.status === "confirmed" && (
                        <PendingActionButton
                          type="button"
                          onClick={() => advance(r.id, "en_route")}
                          pendingLabel="Updating travel status…"
                          className="ml-3 font-bold text-[#2d8242]"
                        >
                          Mark on the way
                        </PendingActionButton>
                      )}
                      {r.ownerOperated === true && r.status === "en_route" && (
                        <PendingActionButton
                          type="button"
                          onClick={() => advance(r.id, "in_progress")}
                          pendingLabel="Starting work…"
                          className="ml-3 font-bold text-[#2d8242]"
                        >
                          Start work
                        </PendingActionButton>
                      )}
                      {r.ownerOperated === true && r.status === "in_progress" && (
                        <PendingActionButton
                          type="button"
                          onClick={() => complete(r.id)}
                          pendingLabel="Completing job…"
                          className="ml-3 font-bold text-[#2d8242]"
                        >
                          Mark completed
                        </PendingActionButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <p className="p-10 text-center text-sm text-[#718078]">
              No bookings have been claimed by your equipment yet.
            </p>
          )}
        </section>
        <Link
          href="/owner/messages"
          className="inline-block rounded-lg bg-[#173c2b] px-4 py-3 text-xs font-bold text-white"
        >
          Open messages
        </Link>
      </div>
    </OwnerShell>
  );
}
