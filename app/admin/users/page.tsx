"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { useAdminCollection } from "@/components/use-admin-collection";
import { AdminDataList } from "@/components/admin-data-list";
import { demoUsers } from "@/lib/admin-demo-data";
export default function AdminUsers() {
  const rows = useAdminCollection("users", demoUsers);
  const filters = [
    {
      field: "role",
      label: "Role",
      options: [
        { label: "Asset owner", value: "asset_owner" },
        { label: "Operator", value: "operator" },
        { label: "Booking agent", value: "booking_agent" },
        { label: "Farmer", value: "farmer" },
        { label: "Operations", value: "operations" },
        { label: "Admin", value: "admin" },
      ],
    },
    {
      field: "verificationStatus",
      label: "Verification",
      options: ["pending", "under_review", "approved", "rejected"].map((value) => ({
        label: value.replaceAll("_", " "),
        value,
      })),
    },
    {
      field: "onboardingStatus",
      label: "Onboarding",
      options: ["submitted", "pending_review", "approved", "rejected", "complete"].map((value) => ({
        label: value.replaceAll("_", " "),
        value,
      })),
    },
  ];
  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <div>
          <AdminBackButton fallback="/admin" />
          <h1 className="mt-2 text-2xl font-extrabold">User directory</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Searchable oversight of every owner, operator, booking agent, and admin account.
          </p>
        </div>
        <AdminDataList
          rows={rows}
          searchFields={["fullName", "displayName", "email", "phone", "address"]}
          filters={filters}
          emptyMessage="No users found."
        >
          {(visibleRows) => (
            <div className="overflow-x-auto border border-[var(--line)] bg-white">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b bg-[#f6f8f4] text-[10px] uppercase text-[var(--muted)]">
                  <tr>
                    <th className="p-4">User</th>
                    <th>Role</th>
                    <th>Verification</th>
                    <th>Onboarding</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((u) => (
                    <tr key={u.id} className="border-t border-[var(--line)]">
                      <td className="p-4">
                        <Link
                          href={`/admin/users/${u.id}`}
                          className="font-bold text-[var(--brand)]"
                        >
                          {u.fullName || u.displayName || u.email || u.id}
                        </Link>
                        <p className="text-[10px] text-[var(--muted)]">{u.email || u.id}</p>
                      </td>
                      <td className="capitalize">{String(u.role || "—").replaceAll("_", " ")}</td>
                      <td className="capitalize">
                        {String(u.verificationStatus || "not submitted").replaceAll("_", " ")}
                      </td>
                      <td className="capitalize">
                        {String(u.onboardingStatus || "—").replaceAll("_", " ")}
                      </td>
                      <td>
                        {u.updatedAt?.toDate ? u.updatedAt.toDate().toLocaleDateString() : "—"}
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
