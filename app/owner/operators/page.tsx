"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function OperatorsPage() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "equipment"),
        where("ownerId", "==", uid),
        where("operatorId", "!=", null),
      ),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/owner/operators/page.tsx query( collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid), where("operatorId", "!=",',
      ),
    );
  }, []);
  return (
    <OwnerShell title="Operators" eyebrow="Operator management">
      <div className="space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold">Your operators</h2>
            <p className="mt-1 text-sm text-[#718078]">
              Operators currently assigned to your equipment.
            </p>
          </div>
          <Link
            href="/owner/operators/marketplace"
            className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
          >
            Browse marketplace
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {rows.map((r) => (
            <article key={r.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <h3 className="text-sm font-extrabold">{r.operatorName || "Assigned operator"}</h3>
              <p className="mt-2 text-xs text-[#718078]">
                Equipment: {r.name || "Assigned equipment"}
              </p>
              <Link
                href={`/owner/operators/${r.operatorId}`}
                className="mt-5 inline-block text-xs font-bold text-[#2d8242]"
              >
                View profile →
              </Link>
            </article>
          ))}
        </div>
        {!rows.length && (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            No assigned operators yet.
          </p>
        )}
      </div>
    </OwnerShell>
  );
}
