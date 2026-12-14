"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { BookingShell } from "@/components/booking-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { initializeInvoicePayment } from "@/lib/booking-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";

type PaymentRecord = {
  id: string;
  amountKobo?: number;
  currency?: string;
  status?: string;
  requestId?: string;
  serviceType?: string;
  createdAt?: { toDate?: () => Date };
};

export default function BookingPaymentDetails() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!paymentId) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "payments", paymentId),
      (snapshot) => {
        setPayment(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
        setLoading(false);
      },
      () => {
        setMessage("Invoice details are unavailable.");
        setLoading(false);
      },
    );
  }, [paymentId]);

  async function payInvoice() {
    setPaying(true);
    setMessage("");
    try {
      const checkout = await initializeInvoicePayment(paymentId);
      window.location.assign(checkout.authorizationUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start invoice payment.");
      setPaying(false);
    }
  }

  const amount =
    typeof payment?.amountKobo === "number"
      ? new Intl.NumberFormat("en-NG", {
          style: "currency",
          currency: payment.currency || "NGN",
          maximumFractionDigits: 0,
        }).format(payment.amountKobo / 100)
      : "Amount unavailable";

  return (
    <BookingShell title="Invoice payment">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/booking/orders" className="text-xs font-bold text-[#2d8242]">
          ← Back to orders
        </Link>
        <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Invoice</p>
          <h2 className="mt-2 text-2xl font-extrabold">Service payment</h2>
          {loading ? (
            <p className="mt-5 text-sm text-[#718078]">Loading invoice…</p>
          ) : !payment ? (
            <p className="mt-5 text-sm text-[#718078]">This invoice could not be found.</p>
          ) : (
            <>
              <dl className="mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-[#f6f8f4] p-4">
                  <dt className="text-[10px] uppercase text-[#718078]">Amount due</dt>
                  <dd className="mt-2 text-xl font-extrabold">{amount}</dd>
                </div>
                <div className="rounded-lg bg-[#f6f8f4] p-4">
                  <dt className="text-[10px] uppercase text-[#718078]">Payment status</dt>
                  <dd className="mt-2 text-sm font-bold capitalize">
                    {payment.status || "pending"}
                  </dd>
                </div>
              </dl>
              {payment.requestId && (
                <Link
                  href={`/booking/requests/${payment.requestId}`}
                  className="mt-4 inline-block text-xs font-bold text-[#2d8242]"
                >
                  View service request →
                </Link>
              )}
              {payment.status === "paid" ? (
                <p className="mt-5 rounded-lg bg-[#eef5ed] p-4 text-sm font-semibold text-[#28743b]">
                  Payment received. Your invoice is settled.
                </p>
              ) : (
                <PendingActionButton
                  type="button"
                  onClick={payInvoice}
                  pendingLabel="Opening secure checkout…"
                  disabled={
                    paying || !["pending", "processing", "failed"].includes(payment.status || "")
                  }
                  className="mt-5 rounded-lg bg-[#2d8242] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Pay {amount}
                </PendingActionButton>
              )}
            </>
          )}
          {message && (
            <p role="status" className="mt-4 rounded-lg bg-[#fff4e5] p-3 text-xs text-[#8f641a]">
              {message}
            </p>
          )}
        </section>
      </div>
    </BookingShell>
  );
}
