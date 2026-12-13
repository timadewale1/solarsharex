"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type PaymentRecord = {
  id: string;
  amountKobo?: number;
  status?: string;
  bookingAgentId?: string;
  ownerId?: string;
  operatorId?: string | null;
  requestId?: string;
  paymentReference?: string;
  createdAt?: { toDate?: () => Date } | string;
};

function formatNgn(amountKobo: number | undefined) {
  if (typeof amountKobo !== "number") return "—";
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amountKobo / 100);
}

export default function AdminPayments() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const page = useAdminPage<PaymentRecord>("payments", {
    demoMode,
    filters: status === "all" ? {} : { status },
    search,
    searchField: "paymentReference",
    pageSize: 25,
  });
  const rows = page.records;

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Finance</p>
          <h2 className="mt-1 text-2xl font-extrabold">Payments and invoices</h2>
          <p className="mt-1 text-sm text-[#718078]">Recent invoices and verified collections.</p>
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
            {["all", "pending", "processing", "paid", "failed", "disputed"].map((value) => (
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
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Invoice</th>
                <th>Request</th>
                <th>Booking agent</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link href={`/admin/payments/${row.id}`} className="text-[#28743b]">
                      {row.id}
                    </Link>
                  </td>
                  <td>
                    {row.requestId ? (
                      <Link href={`/admin/requests/${row.requestId}`} className="text-[#28743b]">
                        {row.requestId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {row.bookingAgentId ? (
                      <Link href={`/admin/users/${row.bookingAgentId}`} className="text-[#28743b]">
                        {row.bookingAgentId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{formatNgn(row.amountKobo)}</td>
                  <td className="capitalize">{row.status || "pending"}</td>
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
              {demoMode
                ? "Payment records are hidden in demo mode."
                : "No matching invoices found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading invoices…</p>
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
