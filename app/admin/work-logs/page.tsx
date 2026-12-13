"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type WorkLog = {
  id: string;
  equipmentId?: string;
  ownerId?: string;
  operatorId?: string;
  operatorName?: string;
  requestId?: string | null;
  serviceType?: string | null;
  workLocation?: string | null;
  startLocation?: string;
  startLatitude?: number;
  startLongitude?: number;
  startedAt?: { toDate?: () => Date } | string;
  createdAt?: string;
};

export default function AdminWorkLogs() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState("serviceType");
  const page = useAdminPage<WorkLog>("workLogs", {
    demoMode,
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
          <h2 className="mt-1 text-2xl font-extrabold">Equipment work logs</h2>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search the selected field (starts with; case-sensitive)"
          className="w-full rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
        />
        <select
          value={searchField}
          onChange={(event) => setSearchField(event.target.value)}
          className="rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-sm"
        >
          <option value="serviceType">Work type</option>
          <option value="startLocation">Start location</option>
          <option value="workLocation">Job location</option>
          <option value="operatorName">Operator name</option>
        </select>
        {page.error && (
          <p role="status" className="text-sm text-red-700">
            {page.error}
          </p>
        )}
        <section className="overflow-x-auto rounded-xl border border-[#dce6dc] bg-white p-5">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#edf1ed] text-[10px] uppercase text-[#718078]">
              <tr>
                <th className="py-3">Session</th>
                <th>Equipment</th>
                <th>Work</th>
                <th>Operator</th>
                <th>Location</th>
                <th>Started</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.equipmentId}-${row.id}`} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link
                      href={`/admin/work-logs/${row.equipmentId}/${row.id}`}
                      className="text-[#28743b]"
                    >
                      {row.id}
                    </Link>
                  </td>
                  <td>
                    {row.equipmentId ? (
                      <Link href={`/admin/equipment/${row.equipmentId}`} className="text-[#28743b]">
                        {row.equipmentId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {row.requestId ? (
                      <Link href={`/admin/requests/${row.requestId}`} className="text-[#28743b]">
                        {row.serviceType || row.requestId}
                      </Link>
                    ) : (
                      row.serviceType || "Not linked to a job"
                    )}
                  </td>
                  <td>
                    {row.operatorId ? (
                      <Link href={`/admin/users/${row.operatorId}`} className="text-[#28743b]">
                        {row.operatorId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{row.startLocation || "—"}</td>
                  <td>
                    {typeof row.startedAt === "string"
                      ? new Date(row.startedAt).toLocaleString()
                      : row.startedAt?.toDate?.().toLocaleString() || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !page.loading && (
            <p className="py-8 text-center text-sm text-[#718078]">
              {demoMode ? "Work logs are hidden in demo mode." : "No work logs found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading work logs…</p>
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
