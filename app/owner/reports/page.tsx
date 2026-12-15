"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function ReportsPage() {
  const [equipment, setEquipment] = useState(0);
  const [jobs, setJobs] = useState(0);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    const a = onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid)),
      (s) => setEquipment(s.size),
      snapshotErrorHandler(
        'app/owner/reports/page.tsx query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid))',
      ),
    );
    const b = onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("claimedByOwnerId", "==", uid),
      ),
      (s) => setJobs(s.size),
      snapshotErrorHandler(
        'app/owner/reports/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("claimedByOwnerId", "==", uid), )',
      ),
    );
    return () => {
      a();
      b();
    };
  }, []);
  return (
    <OwnerShell title="Reports" eyebrow="Portfolio intelligence">
      <div className="space-y-5">
        <h2 className="text-2xl font-extrabold">Portfolio reports</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-xs text-[#718078]">Registered equipment</p>
            <p className="mt-3 text-3xl font-extrabold">{equipment}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-xs text-[#718078]">Owner-claimed jobs</p>
            <p className="mt-3 text-3xl font-extrabold">{jobs}</p>
          </div>
        </div>
        <p className="rounded-lg bg-[#eef5ed] p-4 text-xs text-[#52675a]">
          A clear view of equipment activity and service delivery across your portfolio.
        </p>
      </div>
    </OwnerShell>
  );
}
