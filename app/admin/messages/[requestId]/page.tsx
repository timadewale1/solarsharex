"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminCollection } from "@/components/use-admin-collection";
import { demoMessages, demoRequests, demoUsers } from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function AdminConversation() {
  const { requestId } = useParams<{ requestId: string }>();
  const { demoMode } = useAdminDemo();
  const [rows, setRows] = useState<any[]>([]);
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const users = useAdminCollection("users", demoUsers);
  useEffect(() => {
    if (demoMode) {
      setRows(
        demoMessages
          .filter((message) => message.requestId === requestId)
          .sort((first, second) => first.createdAt.getTime() - second.createdAt.getTime()),
      );
      return;
    }
    setRows([]);
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "serviceRequests", requestId, "messages"),
        orderBy("createdAt", "asc"),
      ),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/admin/messages/[requestId]/page.tsx query( collection(getFirebaseFirestore(), "serviceRequests", requestId, "messages"), orderBy("createdAt", "asc',
      ),
    );
  }, [demoMode, requestId]);
  const request = requests.find((item) => item.id === requestId);
  const participantIds = [
    request?.requesterId,
    request?.bookingAgentId,
    request?.claimedByOwnerId,
    request?.assignedOperatorId,
  ].filter((id, index, values) => typeof id === "string" && values.indexOf(id) === index);
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/messages" />
        <section className="overflow-hidden border border-[#c9d8ca] bg-white">
          <header className="border-b border-[#c9d8ca] bg-[#eaf3e9] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-extrabold text-[#173c2b]">Request conversation</h1>
                <p className="mt-1 text-xs text-[#5e7065]">
                  {request?.serviceType || "Request"} · {requestId} · read-only admin view
                </p>
              </div>
              <Link
                href={`/admin/requests/${requestId}`}
                className="border border-[#2d8242] bg-white px-3 py-2 text-xs font-bold text-[#2d8242]"
              >
                Open request
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {participantIds.map((id) => {
                const person = users.find((user) => user.id === id);
                return (
                  <Link
                    href={`/admin/users/${id}`}
                    key={id}
                    className="border border-[#c9d8ca] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#435247]"
                  >
                    {person?.fullName || person?.displayName || id}
                  </Link>
                );
              })}
            </div>
          </header>
          <div className="max-h-[65vh] space-y-3 overflow-y-auto bg-[#f6f8f4] p-4 sm:p-6">
            {rows.map((message) => {
              const sender = users.find((user) => user.id === message.senderId);
              return (
                <article
                  key={message.id}
                  className="max-w-[min(42rem,90%)] border border-[#dce6dc] bg-white p-4 shadow-sm"
                >
                  <p className="text-sm leading-6">{message.body || "—"}</p>
                  <p className="mt-2 text-[10px] text-[var(--muted)]">
                    {sender?.fullName ||
                      sender?.displayName ||
                      message.senderId ||
                      "Unknown sender"}{" "}
                    ·{" "}
                    {message.createdAt?.toDate
                      ? message.createdAt.toDate().toLocaleString()
                      : message.createdAt instanceof Date
                        ? message.createdAt.toLocaleString()
                        : "—"}
                  </p>
                </article>
              );
            })}
            {!rows.length && (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                No messages in this conversation.
              </p>
            )}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
