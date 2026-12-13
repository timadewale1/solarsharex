"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import { demoUsers } from "@/lib/admin-demo-data";
export default function AdminVerification() {
  const rows = useAdminCollection("users", demoUsers).filter((user) =>
    ["pending", "submitted", "under_review", "rejected"].includes(user.verificationStatus),
  );
  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <AdminBackButton fallback="/admin" />
        <h1 className="text-2xl font-extrabold">Verification queue</h1>
        <p className="text-sm text-[var(--muted)]">
          Review submitted identity and address details before granting workspace access.
        </p>
        <AdminDataList
          rows={rows}
          searchFields={["fullName", "displayName", "email", "phone", "address"]}
          filters={[
            {
              field: "role",
              label: "Role",
              options: [
                { label: "Asset owner", value: "asset_owner" },
                { label: "Operator", value: "operator" },
                { label: "Booking agent", value: "booking_agent" },
                { label: "Farmer", value: "farmer" },
              ],
            },
            {
              field: "verificationStatus",
              label: "Status",
              options: ["pending", "under_review", "rejected"].map((value) => ({
                label: value.replaceAll("_", " "),
                value,
              })),
            },
          ]}
          emptyMessage="No submissions are awaiting review."
        >
          {(visibleRows) => (
            <div className="space-y-3">
              {visibleRows.map((u) => (
                <article
                  key={u.id}
                  className="flex flex-col gap-3 border border-[var(--line)] bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <h2 className="font-extrabold">
                      {u.fullName || u.displayName || u.email || u.id}
                    </h2>
                    <p className="mt-1 text-xs capitalize text-[var(--muted)]">
                      {String(u.role || "user").replaceAll("_", " ")} · {u.verificationStatus}
                    </p>
                  </div>
                  <Link
                    href={`/admin/verification/${u.id}`}
                    className="rounded-lg bg-[var(--brand)] px-3 py-2 text-center text-xs font-bold text-white"
                  >
                    Review submission
                  </Link>
                </article>
              ))}
            </div>
          )}
        </AdminDataList>
      </main>
    </AppShell>
  );
}
