"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function MaintenancePage() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid)),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/owner/maintenance/page.tsx query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid))',
      ),
    );
  }, []);
  const attention = rows.filter((r) => r.status === "maintenance");
  return (
    <OwnerShell title="Maintenance" eyebrow="Asset health">
      <div className="space-y-5">
        <h2 className="text-2xl font-extrabold">Maintenance centre</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#eadfc9] bg-[#fffaf0] p-4">
            <p className="text-xs text-[#8f641a]">Needs attention</p>
            <p className="mt-2 text-2xl font-extrabold">{attention.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-4">
            <p className="text-xs text-[#718078]">Portfolio equipment</p>
            <p className="mt-2 text-2xl font-extrabold">{rows.length}</p>
          </div>
        </div>
        <section className="space-y-3">
          {attention.map((r) => (
            <article key={r.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <h3 className="font-extrabold">{r.name || r.type || "Equipment"}</h3>
              <p className="mt-2 text-xs text-[#718078]">{r.location || "Location pending"}</p>
              <p className="mt-3 text-xs text-[#a66a0b]">
                Maintenance status reported by equipment record.
              </p>
            </article>
          ))}
          {!attention.length && (
            <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
              No equipment currently marked for maintenance.
            </p>
          )}
        </section>
      </div>
    </OwnerShell>
  );
}
