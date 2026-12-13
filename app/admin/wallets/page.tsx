"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type WalletRecord = {
  id: string;
  userId?: string;
  currency?: string;
  availableBalanceKobo?: number;
  totalBalanceKobo?: number;
  availableBalance?: number;
  balance?: number;
};

function balanceLabel(wallet: WalletRecord) {
  if (typeof wallet.availableBalanceKobo === "number") {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: wallet.currency || "NGN",
      maximumFractionDigits: 2,
    }).format(wallet.availableBalanceKobo / 100);
  }
  const legacy = wallet.availableBalance ?? wallet.balance;
  return typeof legacy === "number"
    ? `${wallet.currency || "NGN"} ${legacy.toLocaleString()}`
    : "—";
}

export default function AdminWallets() {
  const { demoMode } = useAdminDemo();
  const page = useAdminPage<WalletRecord>("wallets", {
    demoMode,
    pageSize: 25,
  });
  const rows = page.records;

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Finance</p>
          <h2 className="mt-1 text-2xl font-extrabold">Wallets</h2>
          <p className="mt-1 text-sm text-[#718078]">Balances and linked wallet activity.</p>
        </div>
        {page.error && (
          <p role="status" className="text-sm text-red-700">
            {page.error}
          </p>
        )}
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Wallet</th>
                <th>User</th>
                <th>Available balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((wallet) => (
                <tr key={wallet.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link href={`/admin/wallets/${wallet.id}`} className="text-[#28743b]">
                      {wallet.id}
                    </Link>
                  </td>
                  <td>
                    {wallet.userId ? (
                      <Link href={`/admin/users/${wallet.userId}`} className="text-[#28743b]">
                        {wallet.userId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{balanceLabel(wallet)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !page.loading && (
            <p className="py-8 text-center text-sm text-[#718078]">
              {demoMode ? "Wallet records are hidden in demo mode." : "No wallet records found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading wallets…</p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={page.goPrevious}
              disabled={!page.hasPrevious || page.loading}
              className="rounded border border-[#dce6dc] px-3 py-2 text-xs font-bold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={page.goNext}
              disabled={!page.hasNext || page.loading}
              className="rounded border border-[#dce6dc] px-3 py-2 text-xs font-bold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
