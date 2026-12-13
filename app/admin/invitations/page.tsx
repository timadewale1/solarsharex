"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type Invitation = {
  id: string;
  ownerId?: string;
  operatorId?: string;
  status?: string;
  external?: boolean;
  createdAt?: { toDate?: () => Date } | string;
};

export default function AdminInvitations() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [searchField, setSearchField] = useState("operatorName");
  const page = useAdminPage<Invitation>("operatorInvitations", {
    demoMode,
    filters: status === "all" ? {} : { status },
    search,
    searchField,
    pageSize: 25,
  });
  const rows = page.records;

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">Operations</p>
          <h2 className="mt-1 text-2xl font-extrabold">Operator invitations</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the selected field (starts with; case-sensitive)"
            className="min-w-64 flex-1 rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
          />
          <select
            value={searchField}
            onChange={(event) => setSearchField(event.target.value)}
            className="rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
          >
            <option value="operatorName">Operator name</option>
            <option value="operatorEmail">Operator email</option>
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
          >
            {[
              "all",
              "sent",
              "accepted",
              "declined",
              "cancelled",
              "agreement_pending",
              "agreed",
            ].map((item) => (
              <option key={item} value={item}>
                {item === "all" ? "All statuses" : item}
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
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Invitation</th>
                <th>Owner</th>
                <th>Operator</th>
                <th>Type</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link href={`/admin/invitations/${row.id}`} className="text-[#28743b]">
                      {row.id}
                    </Link>
                  </td>
                  <td>
                    {row.ownerId ? (
                      <Link href={`/admin/users/${row.ownerId}`} className="text-[#28743b]">
                        {row.ownerId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {row.operatorId ? (
                      <Link href={`/admin/users/${row.operatorId}`} className="text-[#28743b]">
                        {row.operatorId}
                      </Link>
                    ) : (
                      "External invite"
                    )}
                  </td>
                  <td>{row.external ? "External" : "Platform"}</td>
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
              {demoMode ? "Invitation records are hidden in demo mode." : "No invitations found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading invitations…</p>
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
