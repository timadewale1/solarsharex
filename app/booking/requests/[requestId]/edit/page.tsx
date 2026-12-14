"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { BookingShell } from "@/components/booking-shell";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { updateServiceRequest } from "@/lib/booking-actions";
export default function EditRequest() {
  const { requestId } = useParams<{ requestId: string }>();
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const r = await updateServiceRequest({
        requestId,
        location: String(f.get("location")),
        requestedDate: String(f.get("requestedDate")),
        notes: String(f.get("notes") || ""),
      });
      setMsg(`Request ${r.status}.`);
    } catch {
      setMsg("Could not save request changes.");
    }
  }
  return (
    <BookingShell title="Edit request">
      <PendingForm
        onSubmit={submit}
        className="mx-auto max-w-2xl rounded-xl border border-[#dce6dc] bg-white p-6"
      >
        <p className="text-xs text-[#718078]">Editing {requestId.toUpperCase()}</p>
        <h2 className="mt-2 text-xl font-extrabold">Edit request details</h2>
        <label className="mt-5 block text-xs font-bold">
          Location
          <input required name="location" className="mt-2 w-full rounded-lg border p-3 text-sm" />
        </label>
        <label className="mt-4 block text-xs font-bold">
          Preferred date
          <input
            required
            name="requestedDate"
            type="date"
            className="mt-2 w-full rounded-lg border p-3 text-sm"
          />
        </label>
        <label className="mt-4 block text-xs font-bold">
          Notes
          <textarea name="notes" className="mt-2 min-h-28 w-full rounded-lg border p-3 text-sm" />
        </label>
        {msg && (
          <p role="status" className="mt-4 text-xs font-semibold text-[#28743b]">
            {msg}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <PendingSubmitButton
            pendingLabel="Saving changes…"
            className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
          >
            Save changes
          </PendingSubmitButton>
          <Link
            href={`/booking/requests/${requestId}`}
            className="rounded-lg border px-4 py-3 text-xs font-bold"
          >
            Cancel
          </Link>
        </div>
      </PendingForm>
    </BookingShell>
  );
}
