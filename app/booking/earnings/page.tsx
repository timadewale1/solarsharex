"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { WalletDashboard } from "@/components/wallet-dashboard";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function Earnings() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "serviceRequests"), where("requesterId", "==", uid)),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/booking/earnings/page.tsx query(collection(getFirebaseFirestore(), "serviceRequests"), where("requesterId", "==", uid))',
      ),
    );
  }, []);
  const verified = rows.filter((r) => ["verified", "paid"].includes(r.status));
  return (
    <BookingShell title="Earnings">
      <div className="space-y-5">
        <WalletDashboard />
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Earnings</p>
          <h2 className="mt-1 text-2xl font-extrabold">Commission overview</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Review earnings tied to work you arranged for your community.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#173c2b] p-5 text-white">
            <p className="text-[10px] uppercase text-white/65">Requests managed</p>
            <p className="mt-3 text-2xl font-extrabold">{rows.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Verified requests</p>
            <p className="mt-3 text-2xl font-extrabold">{verified.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Commission</p>
            <p className="mt-3 text-lg font-extrabold">Pending pricing</p>
            <p className="mt-1 text-xs text-[#718078]">
              The platform calculates job pricing before settlement.
            </p>
          </div>
        </div>
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">Request activity</h3>
          <table className="mt-4 w-full min-w-[580px] text-left text-xs">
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
                  <td>{r.requestedDate || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-8 text-center text-sm text-[#718078]">No request activity yet.</p>
          )}
        </section>
      </div>
    </BookingShell>
  );
}
