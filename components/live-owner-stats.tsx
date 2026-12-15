"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function LiveOwnerStats() {
  const [count, setCount] = useState(0);
  const [jobs, setJobs] = useState(0);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    const a = onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid)),
      (s) => setCount(s.size),
      snapshotErrorHandler(
        'components/live-owner-stats.tsx query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid))',
      ),
    );
    const b = onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("claimedByOwnerId", "==", uid),
      ),
      (s) => setJobs(s.size),
      snapshotErrorHandler(
        'components/live-owner-stats.tsx query( collection(getFirebaseFirestore(), "serviceRequests"), where("claimedByOwnerId", "==", uid), )',
      ),
    );
    return () => {
      a();
      b();
    };
  }, []);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-[#dce6dc] bg-white p-4">
        <p className="text-[10px] font-bold uppercase text-[#718078]">Equipment</p>
        <p className="mt-2 text-2xl font-extrabold">{count}</p>
        <p className="text-[11px] text-[#718078]">Registered equipment</p>
      </div>
      <div className="rounded-xl border border-[#dce6dc] bg-white p-4">
        <p className="text-[10px] font-bold uppercase text-[#718078]">Claimed work</p>
        <p className="mt-2 text-2xl font-extrabold">{jobs}</p>
        <p className="text-[11px] text-[#718078]">Owner requests</p>
      </div>
    </div>
  );
}
