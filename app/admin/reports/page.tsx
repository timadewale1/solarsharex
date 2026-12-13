"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { useAdminCollection } from "@/components/use-admin-collection";
import {
  demoAgreements,
  demoEquipment,
  demoMessages,
  demoNotifications,
  demoOrders,
  demoRequests,
  demoUsers,
} from "@/lib/admin-demo-data";
export default function AdminReports() {
  const users = useAdminCollection("users", demoUsers);
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const equipment = useAdminCollection("equipment", demoEquipment);
  const agreements = useAdminCollection("assignmentAgreements", demoAgreements);
  const orders = useAdminCollection("orders", demoOrders);
  const notifications = useAdminCollection("notifications", demoNotifications);
  const messages = useAdminCollection("messages", demoMessages, {
    collectionGroup: true,
    groupParentField: "requestId",
  });
  const count = (values: string[]) => requests.filter((r) => values.includes(r.status)).length;
  const metrics = [
    { label: "Users", value: users.length, href: "/admin/users" },
    {
      label: "Pending verification",
      value: users.filter((user) =>
        ["pending", "under_review", "rejected"].includes(user.verificationStatus),
      ).length,
      href: "/admin/verification",
    },
    { label: "Equipment assets", value: equipment.length, href: "/admin/equipment" },
    { label: "Service requests", value: requests.length, href: "/admin/requests" },
    { label: "Grouped orders", value: orders.length, href: "/admin/requests" },
    { label: "Agreements", value: agreements.length, href: "/admin/agreements" },
    {
      label: "Conversations",
      value: new Set(messages.map((message) => message.requestId)).size,
      href: "/admin/messages",
    },
    {
      label: "Unread notifications",
      value: notifications.filter((notice) => !notice.read && !notice.readAt).length,
      href: "/admin/notifications",
    },
  ];
  const roles = ["farmer", "booking_agent", "asset_owner", "operator", "operations", "admin"];
  const settlementRequests = requests.filter(
    (request) => ["verified", "paid"].includes(request.status) && request.settlementSnapshot,
  );
  return (
    <AppShell>
      <main className="space-y-6 py-6">
        <AdminBackButton fallback="/admin" />
        <div>
          <h1 className="mt-2 text-2xl font-extrabold">Platform reports</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Platform-wide counts linked to the records behind each report.
          </p>
        </div>
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric, index) => (
            <Link
              href={metric.href}
              key={metric.label}
              className={`border border-[var(--line)] p-5 transition hover:border-[#43a153] ${index % 3 === 0 ? "bg-[#eaf3e9]" : "bg-white"}`}
            >
              <p className="text-2xl font-extrabold">{metric.value}</p>
              <p className="mt-1 text-xs font-semibold text-[var(--muted)]">{metric.label}</p>
            </Link>
          ))}
        </section>
        <section className="grid gap-5 md:grid-cols-3">
          {[
            ["Open", count(["open", "broadcast", "pending", "owner_claimed"])],
            ["In progress", count(["operator_assigned", "in_progress"])],
            ["Completed", count(["completed", "verified", "paid"])],
          ].map(([l, v]) => (
            <Link
              href="/admin/requests"
              className="border border-[var(--line)] bg-white p-5"
              key={String(l)}
            >
              <p className="text-xs font-bold uppercase text-[var(--muted)]">{l} requests</p>
              <p className="mt-2 text-3xl font-extrabold">{v}</p>
            </Link>
          ))}
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">People by role</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {roles.map((role) => (
                <Link
                  href="/admin/users"
                  key={role}
                  className="flex items-center justify-between bg-[#eef5ed] p-3 text-xs"
                >
                  <span className="capitalize">{role.replaceAll("_", " ")}</span>
                  <span className="font-extrabold">
                    {users.filter((user) => user.role === role).length}
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">Equipment condition</h2>
            <div className="mt-3 space-y-2">
              {["available", "active", "maintenance", "inactive"].map((status) => (
                <Link
                  href="/admin/equipment"
                  key={status}
                  className="flex items-center justify-between bg-[#eef5ed] p-3 text-xs"
                >
                  <span className="capitalize">{status}</span>
                  <span className="font-extrabold">
                    {equipment.filter((asset) => asset.status === status).length}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[#c9d8ca] bg-[#eaf3e9] p-5">
            <h2 className="font-extrabold text-[#173c2b]">Settlement records</h2>
            <p className="mt-1 text-xs text-[#5e7065]">
              Amounts appear only when a verified request has a recorded settlement snapshot.
            </p>
            <div className="mt-3 space-y-2">
              {settlementRequests.map((request) => (
                <Link
                  href={`/admin/requests/${request.id}`}
                  key={request.id}
                  className="flex items-center justify-between bg-white p-3 text-xs"
                >
                  <span className="font-bold">{request.id}</span>
                  <span className="capitalize text-[var(--muted)]">{request.status}</span>
                </Link>
              ))}
              {!settlementRequests.length && (
                <p className="bg-white p-3 text-xs text-[var(--muted)]">
                  No settlement records are available yet.
                </p>
              )}
            </div>
          </div>
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">Agreement status</h2>
            <div className="mt-3 space-y-2">
              {agreements.map((agreement) => (
                <Link
                  href={`/admin/agreements/${agreement.id}`}
                  key={agreement.id}
                  className="flex items-center justify-between bg-[#eef5ed] p-3 text-xs"
                >
                  <span className="font-bold">{agreement.id}</span>
                  <span className="capitalize">
                    {String(agreement.status).replaceAll("_", " ")}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
