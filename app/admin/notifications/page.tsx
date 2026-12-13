"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import type { AdminDataRow } from "@/components/use-admin-collection";
import { demoNotifications } from "@/lib/admin-demo-data";
export default function AdminNotifications() {
  const rows = useAdminCollection("notifications", demoNotifications, {
    sortField: "createdAt",
    maxCount: 200,
  }).map((notification): AdminDataRow => ({
    ...notification,
    readState: notification.readAt || notification.read ? "read" : "unread",
  }));
  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <AdminBackButton fallback="/admin" />
        <div>
          <h1 className="mt-2 text-2xl font-extrabold">Notification oversight</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Review platform alerts, recipients, related records, and read state.
          </p>
        </div>
        <AdminDataList
          rows={rows}
          searchFields={["title", "message", "body"]}
          filters={[
            {
              field: "type",
              label: "Type",
              options: ["request_update", "verification", "maintenance", "admin_message"].map(
                (value) => ({ label: value.replaceAll("_", " "), value }),
              ),
            },
            {
              field: "readState",
              label: "Read state",
              options: [
                { label: "Read", value: "read" },
                { label: "Unread", value: "unread" },
              ],
            },
          ]}
          emptyMessage="No notifications are recorded."
        >
          {(visibleRows) => (
            <div className="overflow-x-auto border border-[var(--line)] bg-white">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b bg-[#f6f8f4] text-[10px] uppercase text-[var(--muted)]">
                  <tr>
                    <th className="p-4">Notification</th>
                    <th>Recipient</th>
                    <th>Type</th>
                    <th>Read</th>
                    <th>Related record</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((n) => (
                    <tr key={n.id} className="border-t">
                      <td className="p-4">
                        <p className="font-bold">
                          {n.title || n.message || "Platform notification"}
                        </p>
                        <p className="mt-1 text-[10px] text-[var(--muted)]">{n.body || ""}</p>
                      </td>
                      <td>
                        <Link
                          href={`/admin/users/${n.userId || n.recipientId}`}
                          className="text-[var(--brand)]"
                        >
                          {n.userId || n.recipientId || "—"}
                        </Link>
                      </td>
                      <td className="capitalize">
                        {String(n.type || "general").replaceAll("_", " ")}
                      </td>
                      <td>{n.readAt || n.read ? "Read" : "Unread"}</td>
                      <td>
                        {n.requestId ? (
                          <Link
                            href={`/admin/requests/${n.requestId}`}
                            className="font-bold text-[var(--brand)]"
                          >
                            {n.requestId}
                          </Link>
                        ) : n.equipmentId ? (
                          <Link
                            href={`/admin/equipment/${n.equipmentId}`}
                            className="font-bold text-[var(--brand)]"
                          >
                            {n.equipmentId}
                          </Link>
                        ) : n.agreementId ? (
                          <Link
                            href={`/admin/agreements/${n.agreementId}`}
                            className="font-bold text-[var(--brand)]"
                          >
                            {n.agreementId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{n.createdAt?.toDate ? n.createdAt.toDate().toLocaleString() : "—"}</td>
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
