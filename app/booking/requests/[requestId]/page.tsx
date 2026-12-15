"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { PendingActionButton } from "@/components/pending-actions";
import {
  broadcastServiceRequest,
  cancelServiceRequest,
  confirmServiceRequestSchedule,
  getServicePriceQuote,
  verifyServiceRequest,
} from "@/lib/booking-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function RequestDetail() {
  const { requestId } = useParams<{ requestId: string }>();
  const [request, setRequest] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [priceQuote, setPriceQuote] = useState<{
    quoteId: string;
    equipmentCount: number;
    minimumTotalKobo: number;
    maximumTotalKobo: number;
    expiresAtMs: number;
  } | null>(null);
  const [quoting, setQuoting] = useState(false);
  useEffect(() => {
    if (!requestId) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "serviceRequests", requestId),
      (s) => {
        const current: (Record<string, unknown> & { id: string }) | null = s.exists()
          ? { id: s.id, ...s.data() }
          : null;
        setRequest(current);
        if (
          current &&
          typeof current.priceQuoteId === "string" &&
          typeof current.quoteEquipmentCount === "number" &&
          typeof current.quoteMinimumTotalKobo === "number" &&
          typeof current.quoteMaximumTotalKobo === "number" &&
          typeof current.quoteExpiresAtMs === "number"
        ) {
          setPriceQuote({
            quoteId: current.priceQuoteId,
            equipmentCount: current.quoteEquipmentCount,
            minimumTotalKobo: current.quoteMinimumTotalKobo,
            maximumTotalKobo: current.quoteMaximumTotalKobo,
            expiresAtMs: current.quoteExpiresAtMs,
          });
        } else {
          setPriceQuote(null);
        }
      },
      snapshotErrorHandler(
        'app/booking/requests/[requestId]/page.tsx doc(getFirebaseFirestore(), "serviceRequests", requestId)',
      ),
    );
  }, [requestId]);
  if (!request)
    return (
      <BookingShell title="Request details">
        <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
          We couldn’t find this request. It may have been removed, or you may no longer have access
          to it.
        </div>
      </BookingShell>
    );
  async function getPrice() {
    setQuoting(true);
    setMsg("");
    try {
      if (
        typeof request.hectares !== "number" ||
        typeof request.latitude !== "number" ||
        typeof request.longitude !== "number"
      ) {
        throw new Error("This request needs a farm size and map location before it can be priced.");
      }
      const quote = await getServicePriceQuote({
        serviceType: request.serviceType,
        hectares: request.hectares,
        latitude: request.latitude,
        longitude: request.longitude,
      });
      setPriceQuote(quote);
      setMsg("Price estimate ready. Review it before broadcasting.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not get a price estimate.");
    } finally {
      setQuoting(false);
    }
  }
  async function run(action: "broadcast" | "cancel") {
    try {
      setMsg("Working…");
      if (action === "broadcast") {
        if (!priceQuote || priceQuote.expiresAtMs <= Date.now()) {
          setMsg("Get a fresh price estimate before broadcasting this request.");
          return;
        }
        await broadcastServiceRequest(request.id, priceQuote.quoteId);
      } else {
        await cancelServiceRequest(request.id);
      }
      setMsg(
        action === "broadcast"
          ? "Your request has been sent to nearby equipment owners."
          : "This request has been cancelled.",
      );
    } catch (error) {
      setMsg(
        error instanceof Error ? error.message : "This request is not available for that action.",
      );
    }
  }
  async function verify() {
    setMsg("Verifying completed work…");
    try {
      await verifyServiceRequest(request.id);
      setMsg("Work verified. The invoice is ready for payment.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not verify this completed work.");
    }
  }
  async function confirmSchedule() {
    if (typeof request.proposedDate !== "string" || !request.proposedDate) {
      setMsg("The proposed date is missing. Ask the equipment owner to send a new time.");
      return;
    }
    setMsg("Confirming the proposed schedule…");
    try {
      await confirmServiceRequestSchedule({
        requestId: request.id,
        confirmedDate: request.proposedDate,
      });
      setMsg("Schedule confirmed. The worker can now begin the job.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not confirm the proposed schedule.");
    }
  }
  const formatNgn = (amountKobo: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0,
    }).format(amountKobo / 100);
  const fields = [
    ["Farmer", request.farmerName || request.farmer || "Farmer details pending"],
    ["Phone", request.phone],
    ["Community", request.community],
    ["Farm size", request.farmOrPlot || request.farmSize],
    ["Location", request.location],
    ["Schedule", request.requestedDate],
    ["Service", request.serviceType],
  ];
  return (
    <BookingShell title="Request details">
      <div className="space-y-5">
        <Link href="/booking/orders" className="text-xs font-bold text-[#2d8242]">
          ← Back
        </Link>
        <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <h2 className="mt-2 text-2xl font-extrabold">
            {request.serviceType || "Service request"}
          </h2>
          <p className="mt-1 text-sm capitalize text-[#718078]">
            Status: {request.status || "pending"}
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div className="rounded-lg bg-[#f6f8f4] p-4" key={label}>
                <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                <p className="mt-2 text-sm font-bold">{value || "—"}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 rounded-lg border border-[#edf1ed] p-4 text-sm leading-6">
            {request.notes || "No additional notes."}
          </p>
          {request.settlementSnapshot && (
            <section className="mt-4 rounded-lg border border-[#b7d6bb] bg-[#eef5ed] p-4">
              <h3 className="text-sm font-extrabold">Final price for the selected equipment</h3>
              <p className="mt-1 text-xs text-[#52675a]">
                This total was confirmed when the equipment owner claimed your request.
              </p>
              <dl className="mt-4 space-y-2 text-xs">
                {[
                  ["Equipment service", request.settlementSnapshot.baseKobo],
                  ["Booking coordination", request.settlementSnapshot.bookingAgentFeeKobo],
                  ["Platform service", request.settlementSnapshot.platformFeeKobo],
                  ["Transport", request.settlementSnapshot.transportKobo],
                ].map(([label, amount]) => (
                  <div className="flex justify-between gap-3" key={String(label)}>
                    <dt>{label}</dt>
                    <dd>{formatNgn(Number(amount))}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-[#c9ddca] pt-2 font-extrabold">
                  <dt>Final job total</dt>
                  <dd>{formatNgn(Number(request.settlementSnapshot.totalKobo))}</dd>
                </div>
              </dl>
            </section>
          )}
          {(priceQuote || request.quoteMinimumTotalKobo != null) && (
            <p className="mt-4 rounded-lg bg-[#f6f8f4] p-4 text-sm font-bold">
              Estimated total:{" "}
              {formatNgn(priceQuote?.minimumTotalKobo ?? request.quoteMinimumTotalKobo)} –{" "}
              {formatNgn(priceQuote?.maximumTotalKobo ?? request.quoteMaximumTotalKobo)}
            </p>
          )}
          {request.proposedDate && (
            <p className="mt-4 rounded-lg bg-[#f6f8f4] p-4 text-sm">
              <strong>Proposed job time:</strong> {request.proposedDate}
            </p>
          )}
          {msg && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {msg}
            </p>
          )}
          {request.status === "verified" && (
            <Link
              href={`/booking/payments/${request.id}`}
              className="mt-4 inline-block text-xs font-bold text-[#2d8242]"
            >
              Open invoice and payment →
            </Link>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href={`/booking/requests/${request.id}/edit`}
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Edit request
            </Link>
            <PendingActionButton
              type="button"
              onClick={getPrice}
              pendingLabel="Checking prices…"
              disabled={quoting}
              className="rounded-lg border border-[#dce6dc] px-4 py-3 text-xs font-bold disabled:opacity-50"
            >
              Get / refresh price
            </PendingActionButton>
            <PendingActionButton
              type="button"
              onClick={() => run("broadcast")}
              pendingLabel="Broadcasting request…"
              disabled={!priceQuote || priceQuote.expiresAtMs <= Date.now()}
              className="rounded-lg border border-[#dce6dc] px-4 py-3 text-xs font-bold disabled:opacity-40"
            >
              Broadcast now
            </PendingActionButton>
            <PendingActionButton
              type="button"
              onClick={() => run("cancel")}
              pendingLabel="Cancelling request…"
              className="rounded-lg border border-[#efcaca] px-4 py-3 text-xs font-bold text-[#b42318]"
            >
              Cancel
            </PendingActionButton>
            {request.status === "completed" && (
              <PendingActionButton
                type="button"
                onClick={verify}
                pendingLabel="Verifying work…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
              >
                Verify completed work
              </PendingActionButton>
            )}
            {[
              "operator_assigned",
              "operator_change_requested",
              "customer_time_confirmation",
            ].includes(request.status) && (
              <PendingActionButton
                type="button"
                onClick={confirmSchedule}
                pendingLabel="Confirming schedule…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
              >
                Confirm proposed schedule
              </PendingActionButton>
            )}
          </div>
        </section>
      </div>
    </BookingShell>
  );
}
