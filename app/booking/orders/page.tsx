"use client";
import Link from "next/link";
import { useState } from "react";
import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { PendingActionButton } from "@/components/pending-actions";
import {
  broadcastOrder,
  cancelOrder,
  createBookingOrder,
  getServicePriceQuote,
} from "@/lib/booking-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
type RequestRow = {
  id: string;
  farmerId?: string | null;
  farmerName?: string;
  serviceType?: string;
  location?: string;
  requestedDate?: string;
  status?: string;
  orderId?: string;
  hectares?: number;
  latitude?: number;
  longitude?: number;
};
type OrderRow = {
  id: string;
  requestIds?: string[];
  serviceType?: string;
  status?: string;
  dispatchDate?: string;
};
type PriceQuote = {
  quoteId: string;
  equipmentCount: number;
  minimumTotalKobo: number;
  maximumTotalKobo: number;
  expiresAtMs: number;
};
const formatNgn = (amountKobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amountKobo / 100);
export default function Orders() {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [groups, setGroups] = useState<OrderRow[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [orderQuotes, setOrderQuotes] = useState<Record<string, Record<string, PriceQuote>>>({});
  const [quotingOrderId, setQuotingOrderId] = useState<string | null>(null);
  useEffect(() => {
    let stopRequests: (() => void) | undefined;
    let stopOrders: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopRequests?.();
      stopOrders?.();
      if (!user) {
        setRequests([]);
        setGroups([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const db = getFirebaseFirestore();
      stopRequests = onSnapshot(
        query(collection(db, "serviceRequests"), where("requesterId", "==", user.uid)),
        (snapshot) => {
          setRequests(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
          setLoading(false);
        },
        (error) => {
          console.error("Could not load booking requests", error);
          setStatus("Requests could not be loaded. Check your access and connection.");
          setLoading(false);
        },
      );
      stopOrders = onSnapshot(
        query(collection(db, "orders"), where("bookingAgentId", "==", user.uid)),
        (snapshot) => setGroups(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
        (error) => {
          console.error("Could not load booking orders", error);
          setStatus("Orders could not be loaded. Check your access and connection.");
        },
      );
    });
    return () => {
      stopAuth();
      stopRequests?.();
      stopOrders?.();
    };
  }, []);
  const toggle = (id: string) =>
    setSelected((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  async function group() {
    setStatus("Creating grouped order…");
    try {
      const result = await createBookingOrder(selected);
      setStatus("Your grouped order has been created.");
      setSelected([]);
    } catch (error) {
      console.error("Order grouping failed", error);
      setStatus(mapFirebaseErrorMessage(error, "callable"));
    }
  }
  async function getOrderPrices(order: OrderRow) {
    const requestIds = order.requestIds || [];
    const rows = requests.filter((request) => requestIds.includes(request.id));
    setQuotingOrderId(order.id);
    setStatus("");
    try {
      if (!requestIds.length || rows.length !== requestIds.length)
        throw new Error("Wait for all grouped requests to load before estimating the price.");
      const quotes = await Promise.all(
        rows.map(async (request) => {
          if (
            typeof request.hectares !== "number" ||
            typeof request.latitude !== "number" ||
            typeof request.longitude !== "number" ||
            !request.serviceType
          ) {
            throw new Error(
              "A grouped request is missing its farm size or location. Edit it before continuing.",
            );
          }
          const quote = await getServicePriceQuote({
            serviceType: request.serviceType,
            hectares: request.hectares,
            latitude: request.latitude,
            longitude: request.longitude,
          });
          return [request.id, quote] as const;
        }),
      );
      setOrderQuotes((previous) => ({
        ...previous,
        [order.id]: Object.fromEntries(quotes),
      }));
      setStatus("Price estimates are ready. Review the group total before broadcasting.");
    } catch (error) {
      console.error("Grouped order price estimate failed", error);
      setStatus(
        error instanceof Error ? error.message : mapFirebaseErrorMessage(error, "callable"),
      );
    } finally {
      setQuotingOrderId(null);
    }
  }
  async function broadcast(order: OrderRow) {
    const quotes = orderQuotes[order.id] || {};
    const requestIds = order.requestIds || [];
    if (
      !requestIds.length ||
      requestIds.some(
        (requestId) => !quotes[requestId] || quotes[requestId].expiresAtMs <= Date.now(),
      )
    ) {
      setStatus("Get fresh price estimates for this group before broadcasting.");
      return;
    }
    setStatus("Broadcasting order…");
    try {
      const quoteIds = Object.fromEntries(
        requestIds.map((requestId) => [requestId, quotes[requestId].quoteId]),
      );
      await broadcastOrder(order.id, quoteIds);
      setStatus("Your grouped order has been sent to nearby owners.");
    } catch (error) {
      console.error("Order broadcast failed", error);
      setStatus(
        error instanceof Error ? error.message : mapFirebaseErrorMessage(error, "callable"),
      );
    }
  }
  async function cancel(id: string) {
    setStatus("Cancelling order…");
    try {
      await cancelOrder(id);
      setStatus("Order cancelled.");
    } catch (error) {
      console.error("Order cancellation failed", error);
      setStatus(mapFirebaseErrorMessage(error, "callable"));
    }
  }
  return (
    <BookingShell title="Requests & orders">
      <div className="space-y-7">
        <div>
          <h2 className="text-2xl font-extrabold">Plan, group, and dispatch</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Send a request right away or combine compatible drafts into one dispatch.
          </p>
        </div>
        {status && (
          <p
            role="status"
            className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
          >
            {status}
          </p>
        )}
        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <div className="flex justify-between">
            <div>
              <h3 className="font-extrabold">Individual requests</h3>
              <p className="mt-1 text-xs text-[#718078]">
                Only ungrouped draft requests can be grouped.
              </p>
            </div>
            <Link
              href="/booking/requests/new"
              className="rounded-lg bg-[#2d8242] px-3 py-2 text-xs font-bold text-white"
            >
              New request
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {loading ? (
              <p className="p-4 text-xs text-[#718078]">Loading requests…</p>
            ) : requests.length ? (
              requests.map((request) => {
                const canGroup = request.status === "draft" && !request.orderId;
                return (
                  <div
                    key={request.id}
                    className="flex flex-col gap-3 rounded-lg border border-[#edf1ed] p-4 sm:flex-row sm:items-center"
                  >
                    <button
                      type="button"
                      disabled={!canGroup}
                      aria-pressed={selected.includes(request.id)}
                      onClick={() => toggle(request.id)}
                      className={`h-5 w-5 rounded border text-xs font-bold ${selected.includes(request.id) ? "border-[#2d8242] bg-[#2d8242] text-white" : "border-[#b9c9bc] text-transparent"} disabled:opacity-30`}
                    >
                      ✓
                    </button>
                    <div className="flex-1">
                      <p className="text-sm font-bold">
                        {request.farmerName || "Farm service request"}
                      </p>
                      <p className="mt-1 text-xs text-[#718078]">
                        {request.serviceType || "Service"} ·{" "}
                        {request.location || "Location pending"} ·{" "}
                        {request.requestedDate || "Flexible date"}
                      </p>
                      <p className="mt-1 text-[10px] capitalize text-[#718078]">
                        {String(request.status || "draft").replaceAll("_", " ")}
                      </p>
                    </div>
                    <Link
                      href={`/booking/requests/${request.id.toLowerCase()}`}
                      className="text-xs font-bold text-[#2d8242]"
                    >
                      View
                    </Link>
                    <Link
                      href={`/booking/requests/${request.id.toLowerCase()}/edit`}
                      className="text-xs font-bold"
                    >
                      Edit
                    </Link>
                  </div>
                );
              })
            ) : (
              <p className="p-4 text-xs text-[#718078]">No requests have been created yet.</p>
            )}
          </div>
          <PendingActionButton
            type="button"
            disabled={!selected.length}
            onClick={group}
            pendingLabel="Creating order…"
            className="mt-5 rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:opacity-40"
          >
            Create grouped order ({selected.length})
          </PendingActionButton>
        </section>
        <section>
          <h3 className="font-extrabold">Grouped orders</h3>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {groups.length ? (
              groups.map((group) => {
                const ids = group.requestIds || [];
                const quotes = orderQuotes[group.id] || {};
                const hasQuotes =
                  ids.length > 0 &&
                  ids.every(
                    (requestId) => quotes[requestId] && quotes[requestId].expiresAtMs > Date.now(),
                  );
                const minimumTotal = ids.reduce(
                  (sum, requestId) => sum + (quotes[requestId]?.minimumTotalKobo || 0),
                  0,
                );
                const maximumTotal = ids.reduce(
                  (sum, requestId) => sum + (quotes[requestId]?.maximumTotalKobo || 0),
                  0,
                );
                return (
                  <article
                    key={group.id}
                    className="rounded-xl border border-[#dce6dc] bg-white p-5"
                  >
                    <h4 className="mt-2 font-extrabold">
                      {group.serviceType || "Grouped service order"}
                    </h4>
                    <p className="mt-1 text-xs capitalize text-[#718078]">
                      {group.requestIds?.length || 0} requests ·{" "}
                      {String(group.status || "draft").replaceAll("_", " ")}
                    </p>
                    {hasQuotes && (
                      <p className="mt-3 rounded-lg bg-[#f6f8f4] p-3 text-xs font-bold">
                        Estimated group total: {formatNgn(minimumTotal)} – {formatNgn(maximumTotal)}
                      </p>
                    )}
                    <div className="mt-5 flex flex-wrap gap-3">
                      <Link
                        href={`/booking/orders/${group.id}`}
                        className="text-xs font-bold text-[#2d8242]"
                      >
                        View details
                      </Link>
                      <Link href={`/booking/orders/${group.id}/edit`} className="text-xs font-bold">
                        Edit
                      </Link>
                      <PendingActionButton
                        type="button"
                        disabled={quotingOrderId === group.id}
                        onClick={() => getOrderPrices(group)}
                        pendingLabel="Checking prices…"
                        className="text-xs font-bold text-[#2d8242] disabled:opacity-50"
                      >
                        {hasQuotes ? "Refresh price estimates" : "Get price estimates"}
                      </PendingActionButton>
                      <PendingActionButton
                        type="button"
                        disabled={!hasQuotes}
                        onClick={() => broadcast(group)}
                        pendingLabel="Broadcasting order…"
                        className="text-xs font-bold text-[#2d8242] disabled:opacity-40"
                      >
                        Broadcast
                      </PendingActionButton>
                      <PendingActionButton
                        type="button"
                        onClick={() => cancel(group.id)}
                        pendingLabel="Cancelling order…"
                        className="text-xs font-bold text-[#b42318]"
                      >
                        Cancel
                      </PendingActionButton>
                    </div>
                  </article>
                );
              })
            ) : (
              <p className="text-sm text-[#718078]">No grouped orders yet.</p>
            )}
          </div>
        </section>
      </div>
    </BookingShell>
  );
}
