"use client";

import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getFirebaseFirestore } from "@/lib/firebase/client";

type PaymentRecord = Record<string, unknown> & { id: string };

function formatNgn(amountKobo: unknown) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export default function AdminPaymentDetails() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const { demoMode } = useAdminDemo();
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (demoMode || !paymentId) {
      setPayment(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "payments", paymentId),
      (snapshot) =>
        setPayment(
          snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as PaymentRecord) : null,
        ),
      () => setError("Payment details are not available for this account."),
    );
  }, [demoMode, paymentId]);

  const credits =
    payment?.settlement &&
    typeof payment.settlement === "object" &&
    "walletCredits" in payment.settlement &&
    Array.isArray(payment.settlement.walletCredits)
      ? payment.settlement.walletCredits
      : [];
  const relatedRecords: Array<{ label: string; value: string | null; href: string }> = payment
    ? [
        {
          label: "Request",
          value: typeof payment.requestId === "string" ? payment.requestId : null,
          href: `/admin/requests/${String(payment.requestId || "")}`,
        },
        {
          label: "Booking agent",
          value: typeof payment.bookingAgentId === "string" ? payment.bookingAgentId : null,
          href: `/admin/users/${String(payment.bookingAgentId || "")}`,
        },
        {
          label: "Equipment owner",
          value: typeof payment.ownerId === "string" ? payment.ownerId : null,
          href: `/admin/users/${String(payment.ownerId || "")}`,
        },
        {
          label: "Operator",
          value: typeof payment.operatorId === "string" ? payment.operatorId : null,
          href: `/admin/users/${String(payment.operatorId || "")}`,
        },
        {
          label: "Equipment",
          value: typeof payment.equipmentId === "string" ? payment.equipmentId : null,
          href: `/admin/equipment/${String(payment.equipmentId || "")}`,
        },
        {
          label: "Grouped order",
          value: typeof payment.orderId === "string" ? payment.orderId : null,
          href: `/admin/orders/${String(payment.orderId || "")}`,
        },
      ]
    : [];
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl space-y-5">
        <AdminBackButton fallback="/admin/payments" />
        {error && (
          <p role="status" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!payment ? (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
            {demoMode ? "Payment details are hidden in demo mode." : "Payment record not found."}
          </section>
        ) : (
          <>
            <section className="rounded-xl bg-[#173c2b] p-6 text-white">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#b8e9a4]">
                Invoice and payment
              </p>
              <h1 className="mt-2 break-all text-2xl font-extrabold">{payment.id}</h1>
              <p className="mt-3 text-2xl font-bold">{formatNgn(payment.amountKobo)}</p>
              <p className="mt-1 text-sm capitalize text-white/75">
                {String(payment.status || "pending")}
              </p>
            </section>
            <section className="grid gap-3 sm:grid-cols-2">
              {relatedRecords.map(({ label, value, href }) => (
                <div key={label} className="rounded-lg border border-[#dce6dc] bg-white p-4">
                  <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                  {value ? (
                    <Link
                      href={href}
                      className="mt-2 inline-block break-all text-xs font-bold text-[#28743b]"
                    >
                      {value}
                    </Link>
                  ) : (
                    <p className="mt-2 text-sm">—</p>
                  )}
                </div>
              ))}
            </section>
            <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <h2 className="font-extrabold">Provider record</h2>
              <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#718078]">Paystack reference</dt>
                  <dd className="mt-1 break-all font-semibold">
                    {String(payment.paymentReference || "—")}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#718078]">Transaction ID</dt>
                  <dd className="mt-1">{String(payment.providerTransactionId || "—")}</dd>
                </div>
                <div>
                  <dt className="text-[#718078]">Processing fee</dt>
                  <dd className="mt-1">{formatNgn(payment.providerFeeKobo)}</dd>
                </div>
                <div>
                  <dt className="text-[#718078]">Currency</dt>
                  <dd className="mt-1">{String(payment.currency || "NGN")}</dd>
                </div>
              </dl>
            </section>
            <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <h2 className="font-extrabold">Wallet distribution</h2>
              <ul className="mt-3 divide-y divide-[#edf1ed]">
                {credits.map((credit: unknown, index: number) => {
                  if (!credit || typeof credit !== "object") return null;
                  const item = credit as Record<string, unknown>;
                  const userId = typeof item.userId === "string" ? item.userId : "";
                  return (
                    <li
                      key={`${userId}-${index}`}
                      className="flex flex-wrap justify-between gap-2 py-3 text-xs"
                    >
                      <span>
                        <Link href={`/admin/users/${userId}`} className="font-bold text-[#28743b]">
                          {userId}
                        </Link>
                        <span className="ml-2 capitalize text-[#718078]">
                          {String(item.type || "")}
                        </span>
                      </span>
                      <span className="font-bold">{formatNgn(item.amountKobo)}</span>
                    </li>
                  );
                })}
                <li className="flex justify-between gap-2 py-3 text-xs">
                  <span className="font-bold">Platform fee</span>
                  <span>
                    {formatNgn(
                      payment.settlement &&
                        typeof payment.settlement === "object" &&
                        "platformKobo" in payment.settlement
                        ? payment.settlement.platformKobo
                        : undefined,
                    )}
                  </span>
                </li>
              </ul>
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
