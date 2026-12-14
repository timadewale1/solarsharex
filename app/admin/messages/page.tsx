"use client";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import type { AdminDataRow } from "@/components/use-admin-collection";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { demoMessages, demoRequests, demoUsers } from "@/lib/admin-demo-data";
import { sendPlatformMessage } from "@/lib/booking-actions";

type MessageAudience = "user" | "role" | "all";

export default function AdminMessages() {
  const { demoMode } = useAdminDemo();
  const rows = useAdminCollection("messages", demoMessages, {
    collectionGroup: true,
    groupParentField: "requestId",
  });
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const users = useAdminCollection("users", demoUsers);
  const [audience, setAudience] = useState<MessageAudience>("user");
  const [userSearch, setUserSearch] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [recipientRole, setRecipientRole] = useState("operator");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendStatus, setSendStatus] = useState("");

  const filteredUsers = users.filter((user) => {
    const searchable = `${user.fullName || user.displayName || ""} ${user.email || ""}`;
    return searchable.toLowerCase().includes(userSearch.toLowerCase());
  });
  const messagesByRequest = rows.reduce<Record<string, AdminDataRow[]>>((groups, message) => {
    if (!message.requestId) return groups;
    (groups[message.requestId] ??= []).push(message);
    return groups;
  }, {});
  const conversations: AdminDataRow[] = Object.entries(messagesByRequest).map(
    ([requestId, thread]) => {
      const lastMessage = thread.reduce((latest, message) => {
        const timestamp = (value: any) => value?.toDate?.().getTime?.() ?? value?.getTime?.() ?? 0;
        return timestamp(message.createdAt) > timestamp(latest.createdAt) ? message : latest;
      });
      const request = requests.find((item) => item.id === requestId);
      const participantIds = [
        request?.requesterId,
        request?.bookingAgentId,
        request?.claimedByOwnerId,
        request?.assignedOperatorId,
      ].filter((id, index, values) => typeof id === "string" && values.indexOf(id) === index);
      const participantsText = participantIds
        .map((id) => {
          const user = users.find((candidate) => candidate.id === id);
          return user?.fullName || user?.displayName || user?.email || "";
        })
        .filter(Boolean)
        .join(" · ");
      return {
        id: requestId,
        requestId,
        participantsText: participantsText || "Request participants",
        lastMessage: lastMessage.body || "(empty message)",
        lastSenderId: lastMessage.senderId || "Unknown sender",
        createdAt: lastMessage.createdAt,
        status: request?.status || "unknown",
        messageCount: thread.length,
      };
    },
  );

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demoMode) return;
    setSending(true);
    setSendStatus("");
    try {
      const result = await sendPlatformMessage({
        scope: audience,
        title,
        body,
        ...(audience === "user" ? { userId: recipientId } : {}),
        ...(audience === "role" ? { role: recipientRole } : {}),
      });
      setSendStatus(
        `Message delivered to ${result.sentCount} ${result.sentCount === 1 ? "user" : "users"}.`,
      );
      setTitle("");
      setBody("");
    } catch {
      setSendStatus("Message could not be sent. Confirm admin access and recipient selection.");
    } finally {
      setSending(false);
    }
  }

  return (
    <AppShell>
      <main className="space-y-6 py-6">
        <AdminBackButton fallback="/admin" />
        <div>
          <h1 className="text-2xl font-extrabold">Conversations</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Review request threads. Admin messages are delivered through recipient notifications.
          </p>
        </div>
        <section className="border border-[#c9d8ca] bg-[#eaf3e9] p-5">
          <h2 className="font-extrabold text-[#173c2b]">Send a platform message</h2>
          <p className="mt-1 text-xs text-[#5e7065]">
            Send an in-app message to one person, a role, or every platform user.
          </p>
          <PendingForm
            onSubmit={sendMessage}
            className="mt-4 grid gap-3 md:grid-cols-2"
          >
            <label className="text-xs font-bold">
              Audience
              <select
                value={audience}
                onChange={(event) => setAudience(event.target.value as MessageAudience)}
                className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-xs"
              >
                <option value="user">One user</option>
                <option value="role">Everyone in a role</option>
                <option value="all">All users</option>
              </select>
            </label>
            {audience === "user" && (
              <div className="space-y-2 text-xs font-bold">
                <label className="block">
                  Find user
                  <input
                    value={userSearch}
                    onChange={(event) => setUserSearch(event.target.value)}
                    placeholder="Search name or email"
                    className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-xs font-normal"
                  />
                </label>
                <label className="block">
                  Recipient
                  <select
                    required
                    value={recipientId}
                    onChange={(event) => setRecipientId(event.target.value)}
                    className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-xs"
                  >
                    <option value="">Choose a user</option>
                    {filteredUsers.map((user) => (
                      <option value={user.id} key={user.id}>
                        {user.fullName || user.displayName || user.email || "User"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {audience === "role" && (
              <label className="text-xs font-bold">
                Role
                <select
                  value={recipientRole}
                  onChange={(event) => setRecipientRole(event.target.value)}
                  className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-xs"
                >
                  {[
                    ["farmer", "Farmers"],
                    ["booking_agent", "Booking agents"],
                    ["asset_owner", "Asset owners"],
                    ["operator", "Operators"],
                    ["operations", "Operations"],
                    ["admin", "Admins"],
                  ].map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-xs font-bold md:col-span-2">
              Subject
              <input
                required
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold md:col-span-2">
              Message
              <textarea
                required
                maxLength={4000}
                rows={4}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                className="mt-1.5 block w-full border border-[#c9d8ca] bg-white px-3 py-2.5 text-sm font-normal"
              />
            </label>
            {sendStatus && (
              <p role="status" className="text-xs font-semibold text-[#28743b] md:col-span-2">
                {demoMode ? "Messages can only be sent when viewing current activity." : sendStatus}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <PendingSubmitButton
                pendingLabel="Sending message…"
                disabled={demoMode || sending || (audience === "user" && !recipientId)}
                className="bg-[#2d8242] px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Send message
              </PendingSubmitButton>
              {demoMode && (
                <p className="text-xs text-[#735319]">
                  Sending is unavailable while viewing sample activity.
                </p>
              )}
            </div>
          </PendingForm>
        </section>
        <AdminDataList
          rows={conversations}
          searchFields={["participantsText", "lastMessage"]}
          filters={[
            {
              field: "status",
              label: "Request status",
              options: [
                "broadcast",
                "claimed",
                "operator_assigned",
                "in_progress",
                "completed",
                "verified",
                "paid",
              ].map((value) => ({
                label: value.replaceAll("_", " "),
                value,
              })),
            },
          ]}
          emptyMessage="No conversations are available."
        >
          {(visibleRows) => (
            <div className="space-y-2">
              {visibleRows.map((conversation) => (
                <Link
                  href={`/admin/messages/${conversation.requestId}`}
                  key={conversation.id}
                  className="block border border-[var(--line)] bg-white p-4 transition hover:border-[#43a153]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold">{conversation.participantsText}</p>
                    <span className="text-[10px] font-bold uppercase text-[#28743b]">
                      {conversation.messageCount} messages
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] font-semibold text-[var(--muted)]">
                    Request {conversation.requestId} ·{" "}
                    {String(conversation.status).replaceAll("_", " ")}
                  </p>
                  <p className="mt-3 line-clamp-2 text-xs text-[#435247]">
                    {conversation.lastSenderId}: {conversation.lastMessage}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </AdminDataList>
      </main>
    </AppShell>
  );
}
