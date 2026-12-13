"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";

export default function OperatorRequests() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "serviceRequests"), where("assignedOperatorId", "==", uid)),
      (snapshot) => setRows(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))),
      () => setRows([]),
    );
  }, []);

  return (
    <OperatorShell title="Job requests">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Job requests</p>
          <h2 className="mt-1 text-2xl font-extrabold">Assigned work</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Your owner assigns confirmed work to the equipment you operate. If the time does not
            work, request a change and the owner will coordinate with the booking agent.
          </p>
        </div>
        <div className="space-y-3">
          {rows.length ? (
            rows.map((request) => (
              <article className="rounded-xl border border-[#dce6dc] bg-white p-5" key={request.id}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">
                      {request.serviceType || "Service"}
                    </p>
                    <h3 className="mt-2 text-lg font-extrabold">{request.location || "Location pending"}</h3>
                    <p className="mt-1 text-xs text-[#718078]">
                      {request.equipmentName || "Assigned equipment"} · {request.confirmedDate || request.proposedDate || request.requestedDate || "Schedule pending"}
                    </p>
                  </div>
                  <p className="text-lg font-extrabold">{request.status || "Assigned"}</p>
                </div>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Link
                    href={`/operator/messages?request=${request.id}`}
                    className="rounded-lg border border-[#dce6dc] px-4 py-2 text-center text-xs font-bold"
                  >
                    Request time change
                  </Link>
                  <Link
                    href={`/operator/jobs/${request.id}`}
                    className="rounded-lg bg-[#2d8242] px-4 py-2 text-center text-xs font-bold text-white"
                  >
                    View assignment
                  </Link>
                </div>
              </article>
            ))
          ) : (
            <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
              No assigned work yet.
            </p>
          )}
        </div>
      </div>
    </OperatorShell>
  );
}
