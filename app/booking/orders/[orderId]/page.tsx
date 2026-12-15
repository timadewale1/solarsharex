"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { cancelOrder } from "@/lib/booking-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function OrderDetail() {
  const { orderId } = useParams<{ orderId: string }>();
  const [order, setOrder] = useState<any>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!orderId) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "orders", orderId),
      (s) => setOrder(s.exists() ? { id: s.id, ...s.data() } : null),
      snapshotErrorHandler(
        'app/booking/orders/[orderId]/page.tsx doc(getFirebaseFirestore(), "orders", orderId)',
      ),
    );
  }, [orderId]);
  if (!order)
    return (
      <BookingShell title="Order details">
        <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
          We couldn’t find this order. It may have been removed, or you may no longer have access to
          it.
        </div>
      </BookingShell>
    );
  async function cancel() {
    try {
      setMsg("Cancelling order…");
      await cancelOrder(orderId);
      setMsg("This grouped order has been cancelled.");
    } catch {
      setMsg("This order cannot be cancelled.");
    }
  }
  const ids = Array.isArray(order.requestIds) ? order.requestIds : [];
  return (
    <BookingShell title="Order details">
      <div className="space-y-5">
        <Link href="/booking/orders" className="text-xs font-bold text-[#2d8242]">
          ← Back to orders
        </Link>
        <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <h2 className="mt-2 text-2xl font-extrabold">{order.title || "Grouped service order"}</h2>
          <p className="mt-1 text-sm capitalize text-[#718078]">
            {ids.length} requests · {order.status || "draft"}
          </p>
          <h3 className="mt-7 font-extrabold">Requests in this group</h3>
          <div className="mt-3 space-y-3">
            {ids.map((id: string, index: number) => (
              <div
                key={id}
                className="flex items-center justify-between rounded-lg bg-[#f6f8f4] p-4"
              >
                <p className="text-sm font-bold">Request {index + 1}</p>
                <Link href={`/booking/requests/${id}`} className="text-xs font-bold text-[#2d8242]">
                  View details
                </Link>
              </div>
            ))}
          </div>
          {!ids.length && (
            <p className="mt-3 text-sm text-[#718078]">
              No request references have been attached yet.
            </p>
          )}
          {msg && (
            <p
              role="status"
              className="mt-5 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {msg}
            </p>
          )}
          <div className="mt-6 flex gap-2">
            <Link
              href={`/booking/orders/${orderId}/edit`}
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Edit group date
            </Link>
            <PendingActionButton
              type="button"
              onClick={cancel}
              pendingLabel="Cancelling order…"
              className="rounded-lg border border-[#efcaca] px-4 py-3 text-xs font-bold text-[#b42318]"
            >
              Cancel order
            </PendingActionButton>
          </div>
        </section>
      </div>
    </BookingShell>
  );
}
