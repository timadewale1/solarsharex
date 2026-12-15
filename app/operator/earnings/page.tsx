"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { WalletDashboard } from "@/components/wallet-dashboard";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function OperatorEarnings() {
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
        'app/operator/earnings/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("assignedOperatorId", "==", uid), )',
      ),
    );
  }, []);
  const verified = rows.filter((r) => ["verified", "paid"].includes(r.status));
  return (
    <OperatorShell title="Earnings">
      <div className="space-y-5">
        <WalletDashboard />
        <h2 className="text-2xl font-extrabold">My earnings</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#173c2b] p-5 text-white">
            <p className="text-[10px] uppercase text-white/65">Verified jobs</p>
            <p className="mt-3 text-2xl font-extrabold">{verified.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Assigned jobs</p>
            <p className="mt-3 text-2xl font-extrabold">{rows.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Settlement</p>
            <p className="mt-3 text-2xl font-extrabold">Owner agreed</p>
          </div>
        </div>
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">Verified work</h3>
          <table className="mt-4 w-full min-w-[560px] text-left text-xs">
            <thead className="border-b text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Work</th>
                <th>Service</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {verified.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="py-3">{r.serviceType || "Service work"}</td>
                  <td>{r.serviceType}</td>
                  <td>{r.status}</td>
                  <td>{r.confirmedDate || r.requestedDate || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!verified.length && (
            <p className="py-6 text-center text-sm text-[#718078]">No verified earnings yet.</p>
          )}
        </section>
      </div>
    </OperatorShell>
  );
}
