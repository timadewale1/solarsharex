"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { AdminLocationMap } from "@/components/admin-location-map";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminCollection } from "@/components/use-admin-collection";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { demoOrders, demoRequests, demoUsers, getDemoRequest } from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

export default function AdminRequestDetails() {
  const { requestId } = useParams<{ requestId: string }>();
  const { demoMode } = useAdminDemo();
  const [request, setRequest] = useState<any>(null);
  const users = useAdminCollection("users", demoUsers);
  const orders = useAdminCollection("orders", demoOrders);

  useEffect(() => {
    if (demoMode) {
      setRequest(getDemoRequest(requestId));
      return;
    }
    setRequest(null);
    return onSnapshot(
      doc(getFirebaseFirestore(), "serviceRequests", requestId),
      (snapshot) => setRequest(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
      snapshotErrorHandler(
        'app/admin/requests/[requestId]/page.tsx doc(getFirebaseFirestore(), "serviceRequests", requestId)',
      ),
    );
  }, [demoMode, requestId]);

  if (!request) {
    return (
      <AppShell>
        <main className="py-8">
          <p className="text-sm text-[var(--muted)]">Request not found or still loading.</p>
        </main>
      </AppShell>
    );
  }

  const order = orders.find((candidate) => candidate.requestIds?.includes(request.id));
  const bookingAgentId =
    request.bookingAgentId ||
    (request.requesterRole === "booking_agent" ? request.requesterId : null);
  const bookingAgent = users.find((user) => user.id === bookingAgentId);
  const requester = users.find((user) => user.id === request.requesterId);
  const farmer = users.find((user) => user.id === request.farmerId);
  const owner = users.find((user) => user.id === request.claimedByOwnerId);
  const operator = users.find((user) => user.id === request.assignedOperatorId);
  const equipmentId = request.equipmentId || order?.equipmentId;
  const fields = [
    ["Service type", request.serviceType],
    ["Requester role", request.requesterRole],
    ["Status", String(request.status || "pending").replaceAll("_", " ")],
    ["Farm or plot", request.farmOrPlot],
    ["Requested date", request.requestedDate],
    ["Confirmed date", request.confirmedDate],
    ["Dispatch mode", request.dispatchMode],
    ["Availability", request.availabilityNotes],
    ["Created", request.createdAt?.toDate?.().toLocaleString?.() ?? "—"],
  ];

  return (
    <AppShell>
      <main className="mx-auto max-w-5xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/requests" />
        <section className="border border-[#c9d8ca] bg-white p-6">
          <p className="text-xs uppercase text-[var(--muted)]">
            {order ? `Grouped order · ${order.id}` : "Single service request"}
          </p>
          <h1 className="mt-2 text-2xl font-extrabold">{request.id}</h1>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map(([label, value]) => (
              <div className="bg-[#eef5ed] p-4" key={label}>
                <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
                <p className="mt-2 text-sm font-bold capitalize">{value || "—"}</p>
              </div>
            ))}
          </div>
          {request.notes && (
            <div className="mt-4 border-l-4 border-[#2d8242] bg-[#f6f8f4] p-4">
              <p className="text-xs font-bold">Request notes</p>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{request.notes}</p>
            </div>
          )}
          {order && (
            <div className="mt-4 border border-[#c9d8ca] bg-[#eaf3e9] p-4">
              <h2 className="text-sm font-extrabold text-[#173c2b]">
                Grouped dispatch · {order.title || order.id}
              </h2>
              <p className="mt-1 text-xs text-[#5e7065]">
                {order.status || "draft"} · {order.dispatchDate || "Dispatch date pending"} ·{" "}
                {order.dispatchMode || "Dispatch mode not set"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(Array.isArray(order.requestIds) ? order.requestIds : [])
                  .filter((relatedId: string) => relatedId !== request.id)
                  .map((relatedId: string) => (
                    <Link
                      href={`/admin/requests/${relatedId}`}
                      key={relatedId}
                      className="border border-[#c9d8ca] bg-white px-2.5 py-1.5 text-[10px] font-bold text-[#2d8242]"
                    >
                      Related request {relatedId}
                    </Link>
                  ))}
              </div>
            </div>
          )}
        </section>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Booking agent", bookingAgentId, bookingAgent?.fullName || bookingAgent?.displayName],
            ["Requester", request.requesterId, requester?.fullName || requester?.displayName],
            ["Managed farmer", request.farmerId, farmer?.fullName || farmer?.displayName],
            [
              "Claiming equipment owner",
              request.claimedByOwnerId,
              owner?.fullName || owner?.displayName,
            ],
            [
              "Assigned operator",
              request.assignedOperatorId,
              operator?.fullName || operator?.displayName,
            ],
          ].map(([label, id, name]) => (
            <div className="border border-[var(--line)] bg-white p-4" key={label}>
              <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
              {id ? (
                <Link
                  href={`/admin/users/${id}`}
                  className="mt-2 block text-sm font-bold text-[var(--brand)]"
                >
                  {name || id}
                </Link>
              ) : (
                <p className="mt-2 text-sm text-[var(--muted)]">Not assigned</p>
              )}
            </div>
          ))}
          {equipmentId && (
            <div className="border border-[var(--line)] bg-white p-4">
              <p className="text-[10px] uppercase text-[var(--muted)]">Assigned equipment</p>
              <Link
                href={`/admin/equipment/${equipmentId}`}
                className="mt-2 block text-sm font-bold text-[var(--brand)]"
              >
                {equipmentId}
              </Link>
            </div>
          )}
        </section>
        <AdminLocationMap
          value={{
            label: request.location || "",
            latitude: String(request.latitude ?? ""),
            longitude: String(request.longitude ?? ""),
          }}
        />
        <section className="flex flex-wrap items-center justify-between gap-3 border border-[#c9d8ca] bg-[#eaf3e9] p-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#173c2b]">Conversation</h2>
            <p className="mt-1 text-xs text-[#5e7065]">Read the full request discussion.</p>
          </div>
          <Link
            href={`/admin/messages/${request.id}`}
            className="bg-[#2d8242] px-3 py-2 text-xs font-bold text-white"
          >
            Open conversation
          </Link>
        </section>
        {["verified", "paid"].includes(request.status) && (
          <section className="flex flex-wrap items-center justify-between gap-3 border border-[#c9d8ca] bg-white p-4">
            <div>
              <h2 className="text-sm font-extrabold text-[#173c2b]">Invoice and payment</h2>
              <p className="mt-1 text-xs text-[#5e7065]">
                Review the invoice, provider reference, and settlement distribution.
              </p>
            </div>
            <Link
              href={`/admin/payments/${request.id}`}
              className="bg-[#2d8242] px-3 py-2 text-xs font-bold text-white"
            >
              Open invoice
            </Link>
          </section>
        )}
      </main>
    </AppShell>
  );
}
