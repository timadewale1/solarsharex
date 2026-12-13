"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { collection, doc, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getFirebaseFirestore } from "@/lib/firebase/client";

export default function AdminWalletDetails() {
  const { walletId } = useParams<{ walletId: string }>();
  const { demoMode } = useAdminDemo();
  const [wallet, setWallet] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (demoMode) {
      setWallet(null);
      setTransactions([]);
      setError("");
      return;
    }
    const firestore = getFirebaseFirestore();
    const stopWallet = onSnapshot(
      doc(firestore, "wallets", walletId),
      (snapshot) => setWallet(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
      () => setError("Wallet records are not available for this account."),
    );
    const stopTransactions = onSnapshot(
      query(
        collection(firestore, "wallets", walletId, "transactions"),
        orderBy("createdAt", "desc"),
        limit(50),
      ),
      (snapshot) => setTransactions(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      () => setError("Wallet transactions are not available for this account."),
    );
    return () => {
      stopWallet();
      stopTransactions();
    };
  }, [demoMode, walletId]);

  const balanceKobo =
    typeof wallet?.availableBalanceKobo === "number" ? wallet.availableBalanceKobo : null;
  const balance = wallet?.availableBalance ?? wallet?.balance;

  return (
    <AppShell>
      <main className="mx-auto max-w-4xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/users" />
        <section className="border border-[#c9d8ca] bg-[#173c2b] p-6 text-white">
          <p className="text-[10px] font-bold uppercase text-[#b8e9a4]">Wallet record</p>
          <h1 className="mt-2 text-2xl font-extrabold">{wallet?.id || walletId}</h1>
          {wallet?.userId && (
            <Link
              href={`/admin/users/${wallet.userId}`}
              className="mt-2 inline-block text-xs font-bold text-[#b8e9a4]"
            >
              Open account · {wallet.userId}
            </Link>
          )}
          <p className="mt-4 text-sm text-white/80">
            {balanceKobo !== null
              ? new Intl.NumberFormat("en-NG", {
                  style: "currency",
                  currency: wallet?.currency || "NGN",
                  maximumFractionDigits: 2,
                }).format(balanceKobo / 100)
              : typeof balance === "number"
                ? `${wallet.currency || "NGN"} ${balance.toLocaleString()}`
                : "No wallet balance is recorded."}
          </p>
          {demoMode && (
            <p className="mt-3 text-xs text-white/70">
              Transaction history is not available in this sample view.
            </p>
          )}
        </section>
        <section className="border border-[var(--line)] bg-white p-5">
          <h2 className="font-extrabold">Transactions</h2>
          {error && (
            <p role="status" className="mt-3 text-xs text-[#8f641a]">
              {error}
            </p>
          )}
          <div className="mt-3 divide-y divide-[var(--line)]">
            {transactions.map((transaction) => (
              <article
                key={transaction.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {transaction.description || transaction.type || transaction.id}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--muted)]">
                    {transaction.createdAt?.toDate?.().toLocaleString?.() ||
                      transaction.status ||
                      "—"}
                  </p>
                </div>
                <p className="font-extrabold">
                  {typeof transaction.amountKobo === "number"
                    ? new Intl.NumberFormat("en-NG", {
                        style: "currency",
                        currency: transaction.currency || wallet?.currency || "NGN",
                        maximumFractionDigits: 2,
                      }).format(transaction.amountKobo / 100)
                    : typeof transaction.amount === "number"
                      ? `${transaction.currency || wallet?.currency || "NGN"} ${transaction.amount.toLocaleString()}`
                      : "Amount not recorded"}
                </p>
              </article>
            ))}
          </div>
          {!transactions.length && !demoMode && !error && (
            <p className="py-5 text-sm text-[var(--muted)]">
              No wallet transactions are recorded yet.
            </p>
          )}
        </section>
      </main>
    </AppShell>
  );
}
