"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminPage } from "@/components/use-admin-page";

type Farmer = {
  id: string;
  name?: string;
  phone?: string;
  community?: string;
  bookingAgentId?: string;
  createdAt?: { toDate?: () => Date } | string;
};

export default function AdminFarmers() {
  const { demoMode } = useAdminDemo();
  const [search, setSearch] = useState("");
  const [searchField, setSearchField] = useState("name");
  const page = useAdminPage<Farmer>("farmers", {
    demoMode,
    search,
    searchField,
    pageSize: 25,
  });
  const farmers = page.records;

  return (
    <AppShell>
      <main className="space-y-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#43a153]">People</p>
          <h2 className="mt-1 text-2xl font-extrabold">Farmers</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Farmer profiles created through booking desks.
          </p>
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
          <option value="name">Name</option>
          <option value="phone">Phone</option>
          <option value="community">Community</option>
          <option value="farmLocation">Farm location</option>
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
                <th className="py-3">Farmer</th>
                <th>Phone</th>
                <th>Community</th>
                <th>Booking agent</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {farmers.map((farmer) => (
                <tr key={farmer.id} className="border-t border-[#edf1ed]">
                  <td className="py-4 font-bold">
                    <Link href={`/admin/farmers/${farmer.id}`} className="text-[#28743b]">
                      {farmer.name || farmer.id}
                    </Link>
                  </td>
                  <td>{farmer.phone || "—"}</td>
                  <td>{farmer.community || "—"}</td>
                  <td>
                    {farmer.bookingAgentId ? (
                      <Link
                        href={`/admin/users/${farmer.bookingAgentId}`}
                        className="text-[#28743b]"
                      >
                        {farmer.bookingAgentId}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {typeof farmer.createdAt === "string"
                      ? new Date(farmer.createdAt).toLocaleDateString()
                      : farmer.createdAt?.toDate?.().toLocaleDateString() || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!farmers.length && !page.loading && (
            <p className="py-8 text-center text-sm text-[#718078]">
              {demoMode ? "Farmer records are hidden in demo mode." : "No farmer records found."}
            </p>
          )}
          {page.loading && (
            <p className="py-4 text-center text-xs text-[#718078]">Loading farmers…</p>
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
