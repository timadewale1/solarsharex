"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function DashboardLiveSummary({ role }: { role: "owner" | "operator" | "booking" }) {
  const [data, setData] = useState({ first: 0, second: 0, third: 0 });
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    const db = getFirebaseFirestore();
    const q1 =
      role === "owner"
        ? query(collection(db, "equipment"), where("ownerId", "==", uid))
        : role === "operator"
          ? query(collection(db, "equipment"), where("operatorId", "==", uid))
          : query(collection(db, "farmers"), where("bookingAgentId", "==", uid));
    const q2 =
      role === "booking"
        ? query(collection(db, "serviceRequests"), where("requesterId", "==", uid))
        : query(
            collection(db, "serviceRequests"),
            where(role === "owner" ? "claimedByOwnerId" : "assignedOperatorId", "==", uid),
          );
    const q3 =
      role === "booking"
        ? query(collection(db, "orders"), where("bookingAgentId", "==", uid))
        : role === "operator"
          ? query(collection(db, "operatorInvitations"), where("operatorId", "==", uid))
          : null;
    const a = onSnapshot(
      q1,
      (s) =>
        setData((x) => ({
          ...x,
          first: s.size,
          ...(role === "owner"
            ? { third: s.docs.filter((item) => Boolean(item.data().operatorId)).length }
            : {}),
        })),
      snapshotErrorHandler(
        'components/dashboard-live-summary.tsx role === "owner" ? query(collection(db, "equipment"), where("ownerId", "==", uid)) : role === "operator" ? que',
      ),
    );
    const b = onSnapshot(
      q2,
      (s) => setData((x) => ({ ...x, second: s.size })),
      snapshotErrorHandler(
        'components/dashboard-live-summary.tsx role === "booking" ? query(collection(db, "serviceRequests"), where("requesterId", "==", uid)) : query( collec',
      ),
    );
    const c = q3
      ? onSnapshot(
          q3,
          (s) => {
            const count =
              role === "operator"
                ? s.docs.filter((item) => item.data().status === "sent").length
                : s.docs.filter(
                    (item) => !["completed", "cancelled", "paid"].includes(item.data().status),
                  ).length;
            setData((x) => ({ ...x, third: count }));
          },
          snapshotErrorHandler(
            'components/dashboard-live-summary.tsx role === "booking" ? query(collection(db, "orders"), where("bookingAgentId", "==", uid)) : role === "operator"',
          ),
        )
      : () => {};
    return () => {
      a();
      b();
      c();
    };
  }, [role]);
  const labels =
    role === "owner"
      ? ["Equipment", "Claimed requests", "Assigned operators"]
      : role === "operator"
        ? ["Assigned equipment", "Assigned jobs", "New invitations"]
        : ["Farmers", "Service requests", "Active orders"];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {labels.map((label, i) => (
        <div key={label} className="rounded-xl border border-[#dce6dc] bg-white p-4">
          <p className="text-[10px] font-bold uppercase text-[#718078]">{label}</p>
          <p className="mt-2 text-2xl font-extrabold">
            {i === 0 ? data.first : i === 1 ? data.second : data.third}
          </p>
          <p className="mt-1 text-[11px] text-[#718078]">Current activity</p>
        </div>
      ))}
    </div>
  );
}
