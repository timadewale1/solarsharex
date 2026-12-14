"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { BookingShell } from "@/components/booking-shell";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { updateBookingOrder } from "@/lib/booking-actions";
export default function EditOrder() {
  const { orderId } = useParams<{ orderId: string }>();
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const r = await updateBookingOrder({
        orderId,
        dispatchDate: String(f.get("dispatchDate")),
        notes: String(f.get("notes") || ""),
      });
      setMsg(`Order ${r.status}.`);
    } catch {
      setMsg("Could not save group changes.");
    }
  }
  return (
    <BookingShell title="Edit grouped order">
      <PendingForm
        onSubmit={submit}
        className="mx-auto max-w-2xl rounded-xl border border-[#dce6dc] bg-white p-6"
      >
        <Link href={`/booking/orders/${orderId}`} className="text-xs font-bold text-[#2d8242]">
          ← Back to order
        </Link>
        <h2 className="mt-4 text-xl font-extrabold">Set one dispatch date</h2>
        <p className="mt-2 text-sm text-[#718078]">Requests in a group share one dispatch date.</p>
        <input
          required
          name="dispatchDate"
          type="date"
          className="mt-5 w-full rounded-lg border border-[#dce6dc] p-3 text-sm"
        />
        <textarea
          name="notes"
          className="mt-4 min-h-28 w-full rounded-lg border border-[#dce6dc] p-3 text-sm"
          placeholder="Shared dispatch notes"
        />
        {msg && (
          <p role="status" className="mt-4 text-xs font-semibold text-[#28743b]">
            {msg}
          </p>
        )}
        <PendingSubmitButton
          pendingLabel="Saving group date…"
          className="mt-5 rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
        >
          Save group date
        </PendingSubmitButton>
      </PendingForm>
    </BookingShell>
  );
}
