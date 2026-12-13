"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type LedgerRecord = {
  id: string;
  paymentId?: string;
  requestId?: string;
  amountKobo?: number;
  type?: string;
  providerFeeKobo?: number | null;
  providerReference?: string;
  createdAt?: { toDate?: () => Date } | string;
};

function formatNgn(amountKobo: number | null | undefined) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export default function AdminPlatformLedger() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState("providerReference");
  const page = useAdminPage<LedgerRecord>("platformLedger", {
    demoMode,
    search,
    searchField,
    pageSize: 25,
  });
  const rows = page.records;
  const currentPageTotal = rows.reduce((sum, row) => sum + (row.amountKobo || 0), 0);

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Finance</p>
          <h2 className="mt-1 text-2xl font-extrabold">Platform fee ledger</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Verified platform fees and collection processing costs.
          </p>
        </div>
        <div className="rounded-xl bg-[#173c2b] p-5 text-white">
          <p className="text-[10px] uppercase text-white/65">Filtered records on this page</p>
          <p className="mt-2 text-2xl font-extrabold">{formatNgn(currentPageTotal)}</p>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search the selected field (starts with; case-sensitive)"
          className="w-full rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm sm:max-w-lg"
        />
        <select
          value={searchField}
          onChange={(event) => setSearchField(event.target.value)}
          className="rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
        >
          <option value="providerReference">Provider reference</option>
          <option value="type">Ledger type</option>
        </select>
        {page.error && (
          <p role="status" className="text-sm text-red-700">
            {page.error}
          </p>
        )}
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Ledger entry</th>
                <th>Invoice</th>
                <th>Platform fee</th>
                <th>Paystack fee</th>
                <th>Provider reference</th>
                <th>Recorded</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">{row.id}</td>
                  <td>
                    <Link
                      href={`/admin/payments/${row.paymentId || row.id}`}
                      className="text-[#28743b]"
                    >
                      {row.paymentId || row.id}
                    </Link>
                  </td>
                  <td>{formatNgn(row.amountKobo)}</td>
                  <td>{formatNgn(row.providerFeeKobo)}</td>
                  <td className="break-all">{row.providerReference || "—"}</td>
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
              {demoMode ? "Ledger records are hidden in demo mode." : "No matching ledger entries."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading ledger…</p>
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
