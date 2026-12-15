"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function LiveCount({
  collectionName,
  field,
  label,
}: {
  collectionName: string;
  field: string;
  label: string;
}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), collectionName), where(field, "==", uid)),
      (s) => setN(s.size),
      snapshotErrorHandler(
        'components/workspace-data.tsx query(collection(getFirebaseFirestore(), collectionName), where(field, "==", uid))',
      ),
    );
  }, [collectionName, field]);
  return (
    <div className="rounded-xl border border-[#dce6dc] bg-white p-4">
      <p className="text-[10px] font-bold uppercase text-[#718078]">{label}</p>
      <p className="mt-2 text-2xl font-extrabold">{n}</p>
      <p className="text-[11px] text-[#718078]">Updated automatically</p>
    </div>
  );
}
