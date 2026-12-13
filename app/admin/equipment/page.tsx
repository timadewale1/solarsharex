"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import { demoEquipment } from "@/lib/admin-demo-data";
export default function AdminEquipment() {
  const rows = useAdminCollection("equipment", demoEquipment);
  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <AdminBackButton fallback="/admin" />
        <div>
          <h1 className="mt-2 text-2xl font-extrabold">Equipment oversight</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Monitor registered assets, ownership evidence, assignments, and IoT state.
          </p>
        </div>
        <AdminDataList
          rows={rows}
          searchFields={["name", "type", "category", "location"]}
          filters={[
            {
              field: "type",
              label: "Equipment type",
              options: [
                { label: "Irrigation", value: "Irrigation pump" },
                { label: "Threshing", value: "Thresher" },
                { label: "Milling", value: "Mill" },
                { label: "Haulage", value: "Haulage vehicle" },
              ],
            },
            {
              field: "status",
              label: "Status",
              options: ["available", "active", "maintenance", "inactive"].map((value) => ({
                label: value,
                value,
              })),
            },
          ]}
          emptyMessage="No equipment is registered."
        >
          {(visibleRows) => (
            <div className="overflow-x-auto border border-[var(--line)] bg-white">
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="border-b bg-[#f6f8f4] text-[10px] uppercase text-[var(--muted)]">
                  <tr>
                    <th className="p-4">Equipment</th>
                    <th>Type</th>
                    <th>Owner</th>
                    <th>Operator</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>IoT</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((e) => (
                    <tr key={e.id} className="border-t border-[var(--line)]">
                      <td className="p-4 font-bold">
                        <Link href={`/admin/equipment/${e.id}`} className="text-[var(--brand)]">
                          {e.name || e.id}
                        </Link>
                      </td>
                      <td>{e.type || e.category || "—"}</td>
                      <td>{e.ownerId || "—"}</td>
                      <td>{e.operatorId || "Unassigned"}</td>
                      <td>{e.location || "—"}</td>
                      <td className="capitalize">{e.status || "—"}</td>
                      <td>{e.iotStatus || "Not paired"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminDataList>
      </main>
    </AppShell>
  );
}
