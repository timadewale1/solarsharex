"use client";

import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getFirebaseFirestore } from "@/lib/firebase/client";

type PayoutRecord = Record<string, unknown> & { id: string };

function formatNgn(amountKobo: unknown) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export default function AdminPayoutDetails() {
  const { payoutId } = useParams<{ payoutId: string }>();
  const { demoMode } = useAdminDemo();
  const [payout, setPayout] = useState<PayoutRecord | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (demoMode || !payoutId) {
      setPayout(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "payouts", payoutId),
      (snapshot) =>
        setPayout(
          snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as PayoutRecord) : null,
        ),
      () => setError("Payout details are not available for this account."),
    );
  }, [demoMode, payoutId]);

  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5">
        <AdminBackButton fallback="/admin/payouts" />
        {error && (
          <p role="status" className="text-sm text-red-700">
            {error}
          </p>
        )}
        {!payout ? (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
            {demoMode ? "Payout details are hidden in demo mode." : "Payout record not found."}
          </section>
        ) : (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
              Wallet withdrawal
            </p>
            <h1 className="mt-2 break-all text-2xl font-extrabold">{payout.id}</h1>
            <p className="mt-3 text-2xl font-extrabold">{formatNgn(payout.amountKobo)}</p>
            <p className="mt-1 text-sm capitalize text-[#718078]">
              {String(payout.status || "pending")}
            </p>
            <dl className="mt-6 grid gap-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[#718078]">Account holder</dt>
                <dd className="mt-1">
                  {typeof payout.userId === "string" ? (
                    <Link
                      href={`/admin/users/${payout.userId}`}
                      className="font-bold text-[#28743b]"
                    >
                      {payout.userId}
                    </Link>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[#718078]">Transfer reference</dt>
                <dd className="mt-1 break-all font-semibold">
                  {String(payout.transferReference || "—")}
                </dd>
              </div>
              <div>
                <dt className="text-[#718078]">Provider transfer code</dt>
                <dd className="mt-1 break-all">{String(payout.transferCode || "—")}</dd>
              </div>
              <div>
                <dt className="text-[#718078]">Provider status</dt>
                <dd className="mt-1 capitalize">
                  {String(payout.providerStatus || "awaiting provider confirmation")}
                </dd>
              </div>
              <div>
                <dt className="text-[#718078]">Created</dt>
                <dd className="mt-1">
                  {(payout.createdAt as { toDate?: () => Date } | undefined)
                    ?.toDate?.()
                    .toLocaleString() || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#718078]">Completed</dt>
                <dd className="mt-1">
                  {(payout.completedAt as { toDate?: () => Date } | undefined)
                    ?.toDate?.()
                    .toLocaleString() || "—"}
                </dd>
              </div>
            </dl>
            <Link
              href={`/admin/wallets/${String(payout.userId || "")}`}
              className="mt-6 inline-block text-xs font-bold text-[#28743b]"
            >
              Open wallet →
            </Link>
          </section>
        )}
      </main>
    </AppShell>
  );
}
