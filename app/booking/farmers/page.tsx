"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function Farmers() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "farmers"), where("bookingAgentId", "==", uid)),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/booking/farmers/page.tsx query(collection(getFirebaseFirestore(), "farmers"), where("bookingAgentId", "==", uid))',
      ),
    );
  }, []);
  return (
    <BookingShell title="Farmer intake">
      <div className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-[#43a153]">Farmers</p>
            <h2 className="mt-1 text-2xl font-extrabold">Farmers you support</h2>
            <p className="mt-1 text-sm text-[#718078]">
              Create a farmer record once, then reuse their details whenever they request a service.
            </p>
          </div>
          <Link
            href="/booking/farmers/new"
            className="rounded-lg bg-[#2d8242] px-4 py-2 text-center text-xs font-bold text-white"
          >
            Add new farmer
          </Link>
        </div>
        <div className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white">
          <table className="min-w-[680px] w-full text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase tracking-wider text-[#718078]">
              <tr>
                <th className="p-4">Farmer</th>
                <th className="p-4">Community</th>
                <th className="p-4">Farm size</th>
                <th className="p-4">Location</th>
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr className="border-b border-[#edf1ed] last:border-0" key={f.id}>
                  <td className="p-4 font-bold">
                    {f.name || "Unnamed farmer"}
                    <p className="mt-1 text-[10px] font-normal text-[#718078]">
                      {f.phone || "No phone"}
                    </p>
                  </td>
                  <td className="p-4 text-[#718078]">{f.community || "—"}</td>
                  <td className="p-4">{f.farmSize || "—"}</td>
                  <td className="p-4 text-[#718078]">{f.farmLocation || "—"}</td>
                  <td className="p-4 text-right">
                    <Link
                      href={`/booking/requests/new?farmerId=${f.id}`}
                      className="font-bold text-[#2d8242]"
                    >
                      New request
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <p className="p-8 text-center text-sm text-[#718078]">
              No farmer records yet. Add a farmer to begin capturing requests.
            </p>
          )}
        </div>
      </div>
    </BookingShell>
  );
}
