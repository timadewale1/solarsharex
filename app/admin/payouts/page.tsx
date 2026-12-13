"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type PayoutRecord = {
  id: string;
  userId?: string;
  amountKobo?: number;
  status?: string;
  transferReference?: string;
  createdAt?: { toDate?: () => Date } | string;
};

function formatNgn(amountKobo: number | undefined) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export default function AdminPayouts() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const page = useAdminPage<PayoutRecord>("payouts", {
    demoMode,
    filters: status === "all" ? {} : { status },
    search,
    searchField: "transferReference",
    pageSize: 25,
  });
  const rows = page.records;

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Finance</p>
          <h2 className="mt-1 text-2xl font-extrabold">Payouts and withdrawals</h2>
          <p className="mt-1 text-sm text-[#718078]">Reserved balances and transfer outcomes.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the selected field (starts with; case-sensitive)"
            className="min-w-64 flex-1 rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
          />
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
          >
            {["all", "processing", "completed", "failed"].map((value) => (
              <option key={value} value={value}>
                {value === "all" ? "All statuses" : value}
              </option>
            ))}
          </select>
        </div>
        {page.error && (
          <p role="status" className="text-sm text-red-700">
            {page.error}
          </p>
        )}
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Payout</th>
                <th>User</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Transfer reference</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link href={`/admin/payouts/${row.id}`} className="text-[#28743b]">
                      {row.id}
                    </Link>
                  </td>
                  <td>
                    {row.userId ? (
                      <Link href={`/admin/users/${row.userId}`} className="text-[#28743b]">
                        {row.userId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{formatNgn(row.amountKobo)}</td>
                  <td className="capitalize">{row.status || "pending"}</td>
                  <td className="break-all">{row.transferReference || "—"}</td>
                  <td>
                    {typeof row.createdAt === "string"
                      ? new Date(row.createdAt).toLocaleDateString()
                      : row.createdAt?.toDate?.().toLocaleDateString() || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !page.loading && (
            <p className="py-8 text-center text-sm text-[#718078]">
              {demoMode ? "Payout records are hidden in demo mode." : "No matching payouts found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading payouts…</p>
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
