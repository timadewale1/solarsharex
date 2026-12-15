"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { collection, collectionGroup, doc, onSnapshot, or, query, where } from "firebase/firestore";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { AdminLocationMap } from "@/components/admin-location-map";
import { useAdminCollection } from "@/components/use-admin-collection";
import {
  demoAgreements,
  demoEquipment,
  demoMessages,
  demoRequests,
  demoUsers,
  getDemoUser,
} from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function AdminUserDetails() {
  const { userId } = useParams<{ userId: string }>();
  const { demoMode } = useAdminDemo();
  const [user, setUser] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [agreements, setAgreements] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const users = useAdminCollection("users", demoUsers);
  useEffect(() => {
    if (demoMode) {
      setUser(getDemoUser(userId));
      setRequests(
        demoRequests.filter((request) =>
          [
            request.requesterId,
            (request as Record<string, any>).bookingAgentId,
            (request as Record<string, any>).farmerId,
            request.claimedByOwnerId,
            request.assignedOperatorId,
          ].includes(userId),
        ),
      );
      setEquipment(
        demoEquipment.flatMap((asset) => [
          ...(asset.ownerId === userId ? [{ ...asset, relation: "owner" }] : []),
          ...(asset.operatorId === userId ? [{ ...asset, relation: "operator" }] : []),
        ]),
      );
      setMessages(demoMessages.filter((message) => message.senderId === userId));
      setPayments([]);
      setPayouts([]);
      setAgreements(
        demoAgreements.filter((agreement) =>
          [agreement.ownerId, agreement.operatorId].includes(userId),
        ),
      );
      return;
    }
    setUser(null);
    setRequests([]);
    setEquipment([]);
    setMessages([]);
    setAgreements([]);
    setPayments([]);
    setPayouts([]);
    const db = getFirebaseFirestore();
    const stops = [
      onSnapshot(
        doc(db, "users", userId),
        (s) => setUser(s.exists() ? { id: s.id, ...s.data() } : null),
        snapshotErrorHandler('app/admin/users/[userId]/page.tsx doc(db, "users", userId)'),
      ),
      onSnapshot(
        query(
          collection(db, "serviceRequests"),
          or(
            where("requesterId", "==", userId),
            where("bookingAgentId", "==", userId),
            where("farmerId", "==", userId),
            where("claimedByOwnerId", "==", userId),
            where("assignedOperatorId", "==", userId),
          ),
        ),
        (s) => setRequests(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query( collection(db, "serviceRequests"), or( where("requesterId", "==", userId), where("bookingAgentId", "=="',
        ),
      ),
      onSnapshot(
        query(collection(db, "equipment"), where("ownerId", "==", userId)),
        (s) => setEquipment(s.docs.map((d) => ({ id: d.id, ...d.data(), relation: "owner" }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query(collection(db, "equipment"), where("ownerId", "==", userId))',
        ),
      ),
      onSnapshot(
        query(collection(db, "equipment"), where("operatorId", "==", userId)),
        (s) =>
          setEquipment((current) => [
            ...current.filter((e) => e.relation !== "operator"),
            ...s.docs.map((d) => ({ id: d.id, ...d.data(), relation: "operator" })),
          ]),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query(collection(db, "equipment"), where("operatorId", "==", userId))',
        ),
      ),
      onSnapshot(
        query(collectionGroup(db, "messages"), where("senderId", "==", userId)),
        (s) => setMessages(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query(collectionGroup(db, "messages"), where("senderId", "==", userId))',
        ),
      ),
      onSnapshot(
        query(
          collection(db, "assignmentAgreements"),
          or(where("ownerId", "==", userId), where("operatorId", "==", userId)),
        ),
        (s) => setAgreements(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query( collection(db, "assignmentAgreements"), or(where("ownerId", "==", userId), where("operatorId", "==", us',
        ),
      ),
      onSnapshot(
        query(
          collection(db, "payments"),
          or(
            where("bookingAgentId", "==", userId),
            where("ownerId", "==", userId),
            where("operatorId", "==", userId),
          ),
        ),
        (s) => setPayments(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query( collection(db, "payments"), or( where("bookingAgentId", "==", userId), where("ownerId", "==", userId), ',
        ),
      ),
      onSnapshot(
        query(collection(db, "payouts"), where("userId", "==", userId)),
        (s) => setPayouts(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        snapshotErrorHandler(
          'app/admin/users/[userId]/page.tsx query(collection(db, "payouts"), where("userId", "==", userId))',
        ),
      ),
    ];
    return () => stops.forEach((stop) => stop());
  }, [demoMode, userId]);
  if (!user)
    return (
      <AppShell>
        <main className="py-8">
          <p className="text-sm text-[var(--muted)]">User not found or still loading.</p>
        </main>
      </AppShell>
    );
  const docs = [
    ["Profile image", user.profileImageUrl],
    ["Proof of address", user.proofOfAddressUrl],
    ["Government ID upload", user.governmentIdUrl],
  ];
  const roleRequestField =
    user.role === "asset_owner"
      ? "claimedByOwnerId"
      : user.role === "operator"
        ? "assignedOperatorId"
        : user.role === "booking_agent"
          ? "bookingAgentId"
          : "requesterId";
  const roleRequests = requests.filter(
    (request) =>
      request[roleRequestField] === user.id ||
      (user.role === "booking_agent" && request.requesterId === user.id) ||
      (user.role === "farmer" && request.farmerId === user.id),
  );
  const completedStatuses = ["completed", "verified", "paid"];
  const activeRequests = roleRequests.filter(
    (request) => !completedStatuses.includes(request.status),
  );
  const fulfilledRequests = roleRequests.filter((request) =>
    completedStatuses.includes(request.status),
  );
  const userConversations = Object.values(
    messages.reduce<Record<string, any>>((groups, message) => {
      if (!message.requestId) return groups;
      const dateValue = (value: any) => value?.toDate?.().getTime?.() ?? value?.getTime?.() ?? 0;
      const current = groups[message.requestId];
      if (!current || dateValue(message.createdAt) >= dateValue(current.lastMessage.createdAt)) {
        groups[message.requestId] = { requestId: message.requestId, lastMessage: message };
      }
      return groups;
    }, {}),
  );
  const earningRequests = ["asset_owner", "operator", "booking_agent"].includes(user.role)
    ? fulfilledRequests.filter((request) => request.settlementSnapshot)
    : [];
  return (
    <AppShell>
      <main className="mx-auto max-w-5xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/users" />
        <section className="border border-[var(--line)] bg-white p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row">
            <div>
              <p className="text-xs uppercase tracking-wider text-[var(--muted)]">User profile</p>
              <h1 className="mt-2 text-2xl font-extrabold">
                {user.fullName || user.displayName || user.email || user.id}
              </h1>
              <p className="mt-1 text-sm capitalize text-[var(--muted)]">
                {user.role || "user"} · {user.verificationStatus || "not submitted"}
              </p>
            </div>
            <Link
              href={`/admin/verification/${user.id}`}
              className="h-fit rounded-lg bg-[var(--brand)] px-4 py-3 text-center text-xs font-bold text-white"
            >
              Open verification
            </Link>
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Email", user.email],
              ["Phone", user.phone],
              ["Address", user.address],
              ["Onboarding", user.onboardingStatus],
              ["Experience", user.experience],
            ].map(([label, value]) => (
              <div className="rounded-lg bg-[#f6f8f4] p-4" key={label}>
                <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
                <p className="mt-2 text-sm font-bold">{value || "—"}</p>
              </div>
            ))}
          </div>
          <h2 className="mt-7 font-extrabold">Profile and verification documents</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {docs.map(([label, url]) => (
              <div className="rounded-lg border border-[var(--line)] p-4" key={label}>
                <p className="text-xs font-bold">{label}</p>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-block text-xs font-bold text-[var(--brand)]"
                  >
                    Open document ↗
                  </a>
                ) : (
                  <p className="mt-3 text-xs text-[var(--muted)]">Not submitted</p>
                )}
              </div>
            ))}
          </div>
        </section>
        <AdminLocationMap
          value={{
            label: user.address || "",
            latitude: String(user.latitude ?? ""),
            longitude: String(user.longitude ?? ""),
          }}
        />
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">Equipment relationships</h2>
            <div className="mt-3 space-y-2">
              {equipment.map((e) => (
                <Link
                  href={`/admin/equipment/${e.id}`}
                  key={`${e.relation}-${e.id}`}
                  className="flex items-center justify-between rounded-lg bg-[#f6f8f4] p-3 text-xs"
                >
                  <span className="font-bold">{e.name || e.id}</span>
                  <span className="capitalize text-[var(--muted)]">{e.relation}</span>
                </Link>
              ))}
              {!equipment.length && (
                <p className="py-4 text-sm text-[var(--muted)]">No equipment relationships.</p>
              )}
            </div>
          </div>
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">
              {user.role === "asset_owner"
                ? "Requests claimed"
                : user.role === "operator"
                  ? "Jobs assigned"
                  : user.role === "booking_agent"
                    ? "Requests managed"
                    : "Requests submitted"}
            </h2>
            <div className="mt-3 space-y-2">
              {activeRequests.map((r) => (
                <Link
                  href={`/admin/requests/${r.id}`}
                  key={r.id}
                  className="flex items-center justify-between rounded-lg bg-[#f6f8f4] p-3 text-xs"
                >
                  <span className="font-bold">{r.id}</span>
                  <span className="capitalize text-[var(--muted)]">{r.status || "pending"}</span>
                </Link>
              ))}
              {!activeRequests.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No active work is linked to this user.
                </p>
              )}
            </div>
          </div>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[#c9d8ca] bg-[#eaf3e9] p-5">
            <h2 className="font-extrabold text-[#173c2b]">Requests fulfilled</h2>
            <div className="mt-3 space-y-2">
              {fulfilledRequests.map((request) => (
                <Link
                  href={`/admin/requests/${request.id}`}
                  key={request.id}
                  className="flex items-center justify-between bg-white p-3 text-xs"
                >
                  <span className="font-bold">{request.id}</span>
                  <span className="capitalize text-[var(--muted)]">
                    {String(request.status).replaceAll("_", " ")}
                  </span>
                </Link>
              ))}
              {!fulfilledRequests.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No fulfilled work is linked to this user.
                </p>
              )}
            </div>
          </div>
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">Earnings history</h2>
            <div className="mt-3 space-y-2">
              {earningRequests.map((request) => {
                const settlement = request.settlementSnapshot || {};
                const amount =
                  user.role === "operator"
                    ? settlement.operatorAmount
                    : user.role === "booking_agent"
                      ? settlement.bookingAgentCut
                      : user.role === "asset_owner"
                        ? settlement.ownerAmount
                        : null;
                return (
                  <Link
                    href={`/admin/requests/${request.id}`}
                    key={request.id}
                    className="flex items-center justify-between bg-[#f6f8f4] p-3 text-xs"
                  >
                    <span className="font-bold">Work {request.id}</span>
                    <span className="text-[var(--muted)]">
                      {typeof amount === "number"
                        ? `NGN ${amount.toLocaleString()}`
                        : "Settlement amount not recorded"}
                    </span>
                  </Link>
                );
              })}
              {!earningRequests.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No settlement records are available for this user yet.
                </p>
              )}
            </div>
          </div>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[var(--line)] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Assignment agreements</h2>
              <Link href="/admin/agreements" className="text-xs font-bold text-[var(--brand)]">
                All agreements
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {agreements.map((agreement) => (
                <Link
                  href={`/admin/agreements/${agreement.id}`}
                  key={agreement.id}
                  className="flex items-center justify-between bg-[#f6f8f4] p-3 text-xs"
                >
                  <span className="font-bold">{agreement.id}</span>
                  <span className="capitalize text-[var(--muted)]">
                    {String(agreement.status || "draft").replaceAll("_", " ")}
                  </span>
                </Link>
              ))}
              {!agreements.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No agreements are linked to this user.
                </p>
              )}
            </div>
          </div>
          <div id="wallet" className="border border-[#c9d8ca] bg-[#173c2b] p-5 text-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#b8e9a4]">Wallet</p>
                <h2 className="mt-2 font-extrabold">
                  {user.walletId || user.wallet?.id || "Wallet not connected"}
                </h2>
              </div>
              <Link
                href={`/admin/wallets/${user.walletId || user.wallet?.id || user.id}`}
                className="text-xs font-bold text-[#b8e9a4]"
              >
                Open wallet
              </Link>
            </div>
            <p className="mt-3 text-sm text-white/75">
              {typeof (user.walletBalance ?? user.wallet?.balance) === "number"
                ? `Balance: NGN ${(user.walletBalance ?? user.wallet.balance).toLocaleString()}`
                : "Wallet balance and transaction history are not connected yet."}
            </p>
          </div>
        </section>
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="border border-[var(--line)] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Invoices and payments</h2>
              <Link href="/admin/payments" className="text-xs font-bold text-[var(--brand)]">
                All payments
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {payments.map((payment) => (
                <Link
                  href={`/admin/payments/${payment.id}`}
                  key={payment.id}
                  className="flex items-center justify-between gap-3 bg-[#f6f8f4] p-3 text-xs"
                >
                  <span className="font-bold">{payment.id}</span>
                  <span className="capitalize text-[var(--muted)]">
                    {payment.status || "pending"}
                  </span>
                </Link>
              ))}
              {!payments.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No invoices are linked to this user.
                </p>
              )}
            </div>
          </div>
          <div className="border border-[var(--line)] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold">Withdrawals</h2>
              <Link href="/admin/payouts" className="text-xs font-bold text-[var(--brand)]">
                All payouts
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {payouts.map((payout) => (
                <Link
                  href={`/admin/payouts/${payout.id}`}
                  key={payout.id}
                  className="flex items-center justify-between gap-3 bg-[#f6f8f4] p-3 text-xs"
                >
                  <span className="font-bold">{payout.id}</span>
                  <span className="capitalize text-[var(--muted)]">
                    {payout.status || "pending"}
                  </span>
                </Link>
              ))}
              {!payouts.length && (
                <p className="py-4 text-sm text-[var(--muted)]">
                  No withdrawals are linked to this user.
                </p>
              )}
            </div>
          </div>
        </section>
        <section className="border border-[var(--line)] bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-extrabold">Messages sent by this user</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Conversation oversight is available whether or not a message was reported.
              </p>
            </div>
            <Link href="/admin/messages" className="text-xs font-bold text-[var(--brand)]">
              All messages →
            </Link>
          </div>
          <div className="mt-3 space-y-2">
            {userConversations.map((conversation) => {
              const request = requests.find((item) => item.id === conversation.requestId);
              const participantIds = [
                request?.requesterId,
                request?.bookingAgentId,
                request?.claimedByOwnerId,
                request?.assignedOperatorId,
              ].filter((id) => typeof id === "string" && id !== user.id);
              const participantNames = participantIds
                .map((id) => {
                  const participant = users.find((item) => item.id === id);
                  return participant?.fullName || participant?.displayName || id;
                })
                .join(", ");
              return (
                <Link
                  href={`/admin/messages/${conversation.requestId}`}
                  key={conversation.requestId}
                  className="block border border-[#dce6dc] bg-[#f6f8f4] p-3 text-xs"
                >
                  <p className="font-bold">
                    {participantNames || `Request ${conversation.requestId}`}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[var(--muted)]">
                    {conversation.lastMessage.body || "(empty message)"}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--muted)]">
                    Request {conversation.requestId}
                  </p>
                </Link>
              );
            })}
            {!userConversations.length && (
              <p className="py-4 text-sm text-[var(--muted)]">No messages sent by this user.</p>
            )}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
