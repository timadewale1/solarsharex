"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { WalletDashboard } from "@/components/wallet-dashboard";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
type RequestRow = {
  id: string;
  serviceType?: string;
  status?: string;
  requestedDate?: string;
  confirmedDate?: string;
};
export default function EarningsPage() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("claimedByOwnerId", "==", uid),
      ),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() })) as RequestRow[]),
      snapshotErrorHandler(
        'app/owner/earnings/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("claimedByOwnerId", "==", uid), )',
      ),
    );
  }, []);
  const verified = rows.filter((r) => ["verified", "paid"].includes(r.status || ""));
  const pending = rows.filter((r) => !["verified", "paid", "cancelled"].includes(r.status || ""));
  return (
    <OwnerShell title="Earnings" eyebrow="Financial settlement">
      <div className="space-y-5">
        <WalletDashboard />
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Earnings</p>
          <h2 className="mt-1 text-2xl font-extrabold">Earnings & settlement</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Track the earnings recorded for completed work using your equipment.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#173c2b] p-5 text-white">
            <p className="text-[10px] uppercase text-white/65">Verified jobs</p>
            <p className="mt-3 text-2xl font-extrabold">{verified.length}</p>
            <p className="mt-1 text-xs text-white/70">Ready for settlement</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Pending jobs</p>
            <p className="mt-3 text-2xl font-extrabold">{pending.length}</p>
            <p className="mt-1 text-xs text-[#718078]">Awaiting completion or verification</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Total claimed</p>
            <p className="mt-3 text-2xl font-extrabold">{rows.length}</p>
            <p className="mt-1 text-xs text-[#718078]">Pricing is calculated by the platform</p>
          </div>
        </div>
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">Settlement activity</h3>
          <table className="mt-4 w-full min-w-[620px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Work</th>
                <th>Service</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">{r.serviceType || "Service work"}</td>
                  <td>{r.serviceType || "Service request"}</td>
                  <td className="capitalize">{r.status || "pending"}</td>
                  <td>{r.confirmedDate || r.requestedDate || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-8 text-center text-sm text-[#718078]">
              No settlement activity yet. Completed work will appear here.
            </p>
          )}
        </section>
      </div>
    </OwnerShell>
  );
}
