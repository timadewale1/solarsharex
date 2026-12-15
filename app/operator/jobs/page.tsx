"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function OperatorJobs() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("assignedOperatorId", "==", uid),
      ),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/operator/jobs/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("assignedOperatorId", "==", uid), )',
      ),
    );
  }, []);
  return (
    <OperatorShell title="My jobs">
      <div className="space-y-5">
        <h2 className="text-2xl font-extrabold">Jobs & schedule</h2>
        <div className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-[#f1f7ef] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="px-5 py-3">Work</th>
                <th>Service</th>
                <th>Location</th>
                <th>Schedule</th>
                <th>Status</th>
                <th className="px-5">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#edf1ed]">
                  <td className="px-5 py-4 font-bold">{r.serviceType || "Service work"}</td>
                  <td>{r.serviceType || "Service"}</td>
                  <td>{r.location || "Pending"}</td>
                  <td>{r.confirmedDate || r.proposedDate || r.requestedDate || "Flexible"}</td>
                  <td>{r.status}</td>
                  <td className="px-5">
                    <Link href={`/operator/jobs/${r.id}`} className="font-bold text-[#2d8242]">
                      Open →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="p-8 text-center text-sm text-[#718078]">No assigned jobs yet.</p>
          )}
        </div>
      </div>
    </OperatorShell>
  );
}
