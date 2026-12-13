"use client";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminCollection } from "@/components/use-admin-collection";
import { demoEquipment, demoMessages, demoRequests, demoUsers } from "@/lib/admin-demo-data";

const demoActivity = [
  ["SR-2048", "Irrigation · Kura North", "Broadcast", "/admin/requests/SR-2048"],
  ["USR-102", "Amina Yusuf", "Verification pending", "/admin/users/USR-102"],
  ["EQ-0042", "SunPump Pro 5000", "Operator assigned", "/admin/equipment/EQ-0042"],
];
export default function AdminPage() {
  const { demoMode } = useAdminDemo();
  const users = useAdminCollection("users", demoUsers);
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const equipment = useAdminCollection("equipment", demoEquipment);
  const messages = useAdminCollection("messages", demoMessages, {
    collectionGroup: true,
    groupParentField: "requestId",
  });
  const pendingVerifications = users.filter((user) =>
    ["pending", "submitted", "under_review"].includes(user.verificationStatus),
  ).length;
  const openRequests = requests.filter((request) =>
    ["open", "broadcast", "pending", "owner_claimed"].includes(request.status),
  ).length;
  const activeConversations = new Set(messages.map((message) => message.requestId)).size;
  const cards = [
    [
      pendingVerifications,
      "Pending verification",
      "Review owners, operators, and booking agents.",
      "/admin/verification",
    ],
    [openRequests, "Open requests", "Monitor broadcasts and unmatched work.", "/admin/requests"],
    [equipment.length, "Equipment assets", "Inspect ownership and IoT status.", "/admin/equipment"],
    [
      activeConversations,
      "Active conversations",
      "Review all platform messages.",
      "/admin/messages",
    ],
  ] as const;
  const activity = demoMode
    ? demoActivity
    : [
        ...requests
          .filter((request) => request.status !== "completed")
          .slice(0, 2)
          .map((request) => [
            request.id,
            request.serviceType || "Service request",
            request.status || "Pending",
            `/admin/requests/${request.id}`,
          ]),
        ...users
          .filter((user) =>
            ["pending", "submitted", "under_review"].includes(user.verificationStatus),
          )
          .slice(0, 2)
          .map((user) => [
            user.id,
            user.fullName || user.displayName || user.email,
            "Verification pending",
            `/admin/users/${user.id}`,
          ]),
      ].slice(0, 3);
  return (
    <AppShell>
      <main className="space-y-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-[#43a153]">
              Super-admin operations
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Platform control room</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#718078]">
              A clear view of trust, demand, equipment, service delivery, and conversations.
            </p>
          </div>
          <span className="rounded-full bg-[#fff5df] px-3 py-2 text-[10px] font-bold text-[#8f641a]">
            {demoMode ? "Demo preview" : "Live data"}
          </span>
        </div>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(([value, label, detail, href]) => (
            <Link
              href={href}
              key={label}
              className="rounded-xl border border-[#dce6dc] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#43a153]"
            >
              <p className="text-3xl font-extrabold text-[#173c2b]">{value}</p>
              <p className="mt-2 text-sm font-extrabold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-[#718078]">{detail}</p>
              <span className="mt-4 inline-block text-xs font-bold text-[#2d8242]">
                Open queue →
              </span>
            </Link>
          ))}
        </section>
        <section className="grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-extrabold">Needs attention</h2>
                <p className="mt-1 text-xs text-[#718078]">
                  {demoMode
                    ? "Sample activity across the network."
                    : "Live records needing attention."}
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {activity.map(([id, detail, status, href]) => (
                <Link
                  href={href}
                  key={id}
                  className="flex items-center justify-between rounded-lg bg-[#f6f8f4] p-4"
                >
                  <div>
                    <p className="text-sm font-bold">{id}</p>
                    <p className="mt-1 text-xs text-[#718078]">{detail}</p>
                  </div>
                  <span className="rounded-full bg-[#fff5df] px-2 py-1 text-[10px] font-bold text-[#8f641a]">
                    {status}
                  </span>
                </Link>
              ))}
              {!activity.length && (
                <p className="rounded-lg bg-[#f6f8f4] p-4 text-sm text-[#718078]">
                  No records need attention right now.
                </p>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-[#173c2b] p-5 text-white">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#b8e9a4]">
              Operations pulse
            </p>
            <h2 className="mt-3 text-xl font-extrabold">Keep the network moving.</h2>
            <p className="mt-2 text-sm leading-6 text-white/70">
              Use the sidebar to move from the overview into verification, people, equipment,
              requests, conversations, agreements, and reports.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/admin/users"
                className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#173c2b]"
              >
                Browse users
              </Link>
              <Link
                href="/admin/reports"
                className="rounded-lg border border-white/30 px-3 py-2 text-xs font-bold text-white"
              >
                View reports
              </Link>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
