"use client";

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import type { AdminDataRow } from "@/components/use-admin-collection";
import { demoOrders, demoRequests } from "@/lib/admin-demo-data";

export default function AdminRequests() {
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const orders = useAdminCollection("orders", demoOrders);
  const groupedRequestIds = new Set(orders.flatMap((order) => order.requestIds ?? []));
  const rows = requests.map((request): AdminDataRow => ({
    ...request,
    requestType: groupedRequestIds.has(request.id) ? "grouped" : "single",
  }));

  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <AdminBackButton fallback="/admin" />
        <div>
          <h1 className="text-2xl font-extrabold">Requests</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Follow single requests and grouped dispatches from intake through verified completion.
          </p>
        </div>
        <AdminDataList
          rows={rows}
          searchFields={["serviceType", "location"]}
          filters={[
            {
              field: "requestType",
              label: "Request type",
              options: [
                { label: "Single request", value: "single" },
                { label: "Grouped order", value: "grouped" },
              ],
            },
            {
              field: "status",
              label: "Status",
              options: [
                "draft",
                "broadcast",
                "claimed",
                "equipment_selected",
                "time_proposed",
                "operator_assigned",
                "operator_change_requested",
                "customer_time_confirmation",
                "confirmed",
                "requested",
                "demand_building",
                "matched",
                "accepted",
                "en_route",
                "in_progress",
                "completed",
                "verified",
                "paid",
                "cancelled",
              ].map((value) => ({ label: value.replaceAll("_", " "), value })),
            },
          ]}
          emptyMessage="No requests are available."
        >
          {(visibleRows) => (
            <div className="overflow-x-auto border border-[var(--line)] bg-white">
              <table className="w-full min-w-[1000px] text-left text-xs">
                <thead className="border-b bg-[#eaf3e9] text-[10px] uppercase text-[var(--muted)]">
                  <tr>
                    <th className="p-4">Request</th>
                    <th>Type</th>
                    <th>Service</th>
                    <th>Booking agent</th>
                    <th>Owner</th>
                    <th>Operator</th>
                    <th>Status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((request) => (
                    <tr key={request.id} className="border-t border-[var(--line)]">
                      <td className="p-4 font-bold">{request.id}</td>
                      <td className="capitalize">
                        {request.requestType === "grouped" ? "Grouped order" : "Single request"}
                      </td>
                      <td>{request.serviceType || "—"}</td>
                      <td>
                        {request.bookingAgentId || request.requesterId ? (
                          <Link
                            href={`/admin/users/${request.bookingAgentId || request.requesterId}`}
                            className="text-[var(--brand)]"
                          >
                            {request.bookingAgentId || request.requesterId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {request.claimedByOwnerId ? (
                          <Link
                            href={`/admin/users/${request.claimedByOwnerId}`}
                            className="text-[var(--brand)]"
                          >
                            {request.claimedByOwnerId}
                          </Link>
                        ) : (
                          "Unclaimed"
                        )}
                      </td>
                      <td>
                        {request.assignedOperatorId ? (
                          <Link
                            href={`/admin/users/${request.assignedOperatorId}`}
                            className="text-[var(--brand)]"
                          >
                            {request.assignedOperatorId}
                          </Link>
                        ) : (
                          "Unassigned"
                        )}
                      </td>
                      <td className="capitalize">
                        {String(request.status || "pending").replaceAll("_", " ")}
                      </td>
                      <td>
                        <Link
                          href={`/admin/requests/${request.id}`}
                          className="font-bold text-[var(--brand)]"
                        >
                          Open
                        </Link>
                      </td>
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
