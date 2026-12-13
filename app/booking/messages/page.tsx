"use client";
import { useEffect, useState } from "react";
import { Suspense } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useSearchParams } from "next/navigation";
import { BookingShell } from "@/components/booking-shell";
import { RequestMessageThread } from "@/components/request-message-thread";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";

type RequestOption = { id: string; serviceType?: string; location?: string; status?: string };

function BookingMessagesContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("request") || "";
  const [requests, setRequests] = useState<RequestOption[]>([]);
  const [requestId, setRequestId] = useState<string | null>(null);

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "serviceRequests"), where("requesterId", "==", uid)),
      (snapshot) => {
        const rows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as RequestOption[];
        setRequests(rows);
        setRequestId((current) =>
          rows.some((request) => request.id === requestedId)
            ? requestedId
            : rows.some((request) => request.id === current)
              ? current
              : (rows[0]?.id ?? null),
        );
      },
      () => setRequests([]),
    );
  }, [requestedId]);

  return (
    <BookingShell title="Messages">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Messages</p>
          <h2 className="mt-1 text-2xl font-extrabold">Request conversations</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Stay connected to owners and operators while work is scheduled.
          </p>
        </div>
        {requests.length > 0 && (
          <label className="block max-w-xl text-xs font-bold">
            Service request
            <select
              value={requestId || ""}
              onChange={(event) => setRequestId(event.target.value)}
              className="mt-2 w-full rounded-lg border border-[#dce6dc] bg-white p-3 text-sm"
            >
              {requests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.serviceType || "Service"} · {request.location || "Location to be confirmed"} ·{" "}
                  {request.status || "open"}
                </option>
              ))}
            </select>
          </label>
        )}
        {requestId ? (
          <RequestMessageThread requestId={requestId} />
        ) : (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            No booking requests yet.
          </p>
        )}
      </div>
    </BookingShell>
  );
}

export default function BookingMessages() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-[#718078]">Loading conversations…</p>}>
      <BookingMessagesContent />
    </Suspense>
  );
}
