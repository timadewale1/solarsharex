"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { confirmServiceRequestSchedule } from "@/lib/booking-actions";

type ScheduleRequest = {
  id: string;
  serviceType?: string;
  location?: string;
  proposedDate?: string;
  operatorChangeReason?: string;
};

export default function ConfirmSchedule() {
  const [requests, setRequests] = useState<ScheduleRequest[]>([]);
  const [requestId, setRequestId] = useState("");
  const [confirmedDate, setConfirmedDate] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests"),
        where("claimedByOwnerId", "==", uid),
        where("status", "==", "operator_change_requested"),
      ),
      (snapshot) => {
        const rows = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as ScheduleRequest[];
        setRequests(rows);
        setRequestId((current) =>
          rows.some((row) => row.id === current) ? current : rows[0]?.id || "",
        );
        setConfirmedDate((current) => current || rows[0]?.proposedDate || "");
      },
      () => setRequests([]),
    );
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("Confirming schedule…");
    try {
      const result = await confirmServiceRequestSchedule({
        requestId,
        confirmedDate,
      });
      setStatus(`Schedule confirmed. Request status: ${result.status}`);
    } catch {
      setStatus("Could not confirm this schedule. It may no longer be awaiting confirmation.");
    }
  }
  return (
    <OwnerShell title="Confirm schedule" eyebrow="Operator change request">
      <div className="mx-auto max-w-2xl">
        <PendingForm onSubmit={submit} className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <p className="text-xs text-[#718078]">Operator requested a different time</p>
          <h2 className="mt-2 text-2xl font-extrabold">Confirm the revised schedule</h2>
          <p className="mt-2 text-sm leading-6 text-[#718078]">
            Confirming updates the shared request for the booking agent and operator.
          </p>
          <label className="mt-6 block text-xs font-bold">
            Request
            <select
              required
              value={requestId}
              onChange={(event) => {
                const selected = requests.find((request) => request.id === event.target.value);
                setRequestId(event.target.value);
                setConfirmedDate(selected?.proposedDate || "");
              }}
              className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
              disabled={!requests.length}
            >
              {!requests.length && (
                <option value="">No schedule changes awaiting confirmation</option>
              )}
              {requests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.serviceType || "Service"} · {request.location || "Location to be confirmed"}
                </option>
              ))}
            </select>
          </label>
          {requests.find((request) => request.id === requestId)?.operatorChangeReason && (
            <p className="mt-3 rounded-lg bg-[#f6f8f4] p-3 text-xs text-[#718078]">
              Operator's reason:{" "}
              {requests.find((request) => request.id === requestId)?.operatorChangeReason}
            </p>
          )}
          <label className="mt-4 block text-xs font-bold">
            Confirmed date and time
            <input
              required
              value={confirmedDate}
              onChange={(event) => setConfirmedDate(event.target.value)}
              type="datetime-local"
              className="mt-2 w-full rounded-lg border p-3 text-sm"
            />
          </label>
          {status && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {status}
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <PendingSubmitButton
              pendingLabel="Confirming schedule…"
              disabled={!requestId || !confirmedDate}
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Confirm schedule
            </PendingSubmitButton>
            <Link
              href="/owner/jobs"
              className="rounded-lg border border-[#dce6dc] px-4 py-3 text-xs font-bold"
            >
              Back to jobs
            </Link>
          </div>
        </PendingForm>
      </div>
    </OwnerShell>
  );
}
