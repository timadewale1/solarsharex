"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { claimServiceRequest } from "@/lib/booking-actions";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";

type Feed = {
  status?: string;
  serviceType?: string;
  location?: string;
  requestedDate?: string;
  hectares?: number;
  eligibleEquipmentIds?: string[];
};
type RequestDetails = Record<string, unknown> & { id: string };
type EquipmentOption = { id: string; name?: string; type?: string };
const formatNgn = (amountKobo: unknown) =>
  typeof amountKobo === "number"
    ? new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 0,
      }).format(amountKobo / 100)
    : "—";

export default function OwnerRequestDetails() {
  const { requestId } = useParams<{ requestId: string }>();
  const router = useRouter();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [request, setRequest] = useState<RequestDetails | null>(null);
  const [equipment, setEquipment] = useState<EquipmentOption[]>([]);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid || !requestId) return;
    const stopEquipment = onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid)),
      (snapshot) =>
        setEquipment(
          snapshot.docs.map((item) => {
            const data = item.data();
            return {
              id: item.id,
              name: typeof data.name === "string" ? data.name : undefined,
              type: typeof data.type === "string" ? data.type : undefined,
            };
          }),
        ),
      (error) => console.error("Could not load matching equipment details", error),
    );
    const stopFeed = onSnapshot(
      doc(getFirebaseFirestore(), "ownerRequestFeeds", `${requestId}_${uid}`),
      (snapshot) => {
        const nextFeed = snapshot.exists() ? (snapshot.data() as Feed) : null;
        setFeed(nextFeed);
        const ids = nextFeed?.eligibleEquipmentIds ?? [];
        setSelectedEquipmentId((current) =>
          ids.length === 1 ? ids[0] : ids.includes(current) ? current : "",
        );
      },
      (error) => {
        console.error("Could not load owner request details", error);
        setMessage("Request details could not be loaded.");
      },
    );
    return () => {
      stopEquipment();
      stopFeed();
    };
  }, [requestId]);

  useEffect(() => {
    if (feed?.status !== "claimed" || !requestId) {
      setRequest(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "serviceRequests", requestId),
      (snapshot) => setRequest(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
      (error) => {
        console.error("Could not load claimed request details", error);
        setMessage("Claimed request details could not be loaded.");
      },
    );
  }, [feed?.status, requestId]);

  async function claim() {
    if (!selectedEquipmentId) {
      setMessage("Choose the equipment you want to use for this request.");
      return;
    }
    setMessage("Claiming request…");
    try {
      const result = await claimServiceRequest(requestId, selectedEquipmentId);
      setMessage(`Request claimed. Final job total: ${formatNgn(result.totalKobo)}.`);
      router.push(`/owner/requests/${requestId}/assign`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : mapFirebaseErrorMessage(error, "callable"),
      );
    }
  }

  if (!feed)
    return (
      <OwnerShell title="Request details">
        <p role="status" className="rounded-lg bg-[#fff5df] p-4 text-sm text-[#8f641a]">
          {message || "This request is not available to your equipment."}
        </p>
      </OwnerShell>
    );

  const equipmentIds = feed.eligibleEquipmentIds ?? [];
  const snapshot = request?.settlementSnapshot as
    | {
        totalKobo?: number;
        baseKobo?: number;
        bookingAgentFeeKobo?: number;
        platformFeeKobo?: number;
        transportKobo?: number;
      }
    | undefined;

  return (
    <OwnerShell title="Request details" eyebrow="Nearby service request">
      <div className="mx-auto max-w-3xl space-y-5">
        <Link href="/owner/requests" className="text-xs font-bold text-[#2d8242]">
          ← Back to request queue
        </Link>
        <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <p className="text-xs font-semibold capitalize text-[#43a153]">
            {feed.serviceType || "Farm service"}
          </p>
          <h2 className="mt-1 text-2xl font-extrabold">Service request</h2>
          <p className="mt-2 text-sm text-[#718078]">
            {feed.location || "Location pending"} · {feed.hectares ?? "—"} hectares
          </p>
          <p className="mt-1 text-xs text-[#718078]">
            Requested date: {feed.requestedDate || "Flexible"}
          </p>

          {feed.status === "open" && (
            <div className="mt-6">
              {equipmentIds.length > 1 && (
                <label className="block text-xs font-bold">
                  Choose equipment
                  <select
                    value={selectedEquipmentId}
                    onChange={(event) => setSelectedEquipmentId(event.target.value)}
                    className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
                  >
                    <option value="">Select equipment</option>
                    {equipmentIds.map((id) => (
                      <option key={id} value={id}>
                        {equipment.find((item) => item.id === id)?.name ||
                          equipment.find((item) => item.id === id)?.type ||
                          "Equipment"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {equipmentIds.length === 1 && (
                <p className="text-xs text-[#718078]">
                  One matching equipment item will be selected automatically.
                </p>
              )}
              <PendingActionButton
                type="button"
                onClick={claim}
                pendingLabel="Claiming request…"
                disabled={!selectedEquipmentId}
                className="mt-4 rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
              >
                Claim request
              </PendingActionButton>
            </div>
          )}

          {feed.status === "claimed" && (
            <>
              <p className="mt-5 text-xs font-semibold capitalize text-[#28743b]">
                Status: {String(request?.status || "claimed").replaceAll("_", " ")}
              </p>
              {snapshot && (
                <div className="mt-5 rounded-lg bg-[#f6f8f4] p-4">
                  <h3 className="text-sm font-extrabold">Price confirmed for this job</h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt>Equipment service</dt>
                      <dd>{formatNgn(snapshot.baseKobo)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Booking coordination</dt>
                      <dd>{formatNgn(snapshot.bookingAgentFeeKobo)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Platform service</dt>
                      <dd>{formatNgn(snapshot.platformFeeKobo)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Transport</dt>
                      <dd>{formatNgn(snapshot.transportKobo)}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-t pt-2 font-extrabold">
                      <dt>Final total</dt>
                      <dd>{formatNgn(snapshot.totalKobo)}</dd>
                    </div>
                  </dl>
                </div>
              )}
              {request?.status === "claimed" && (
                <Link
                  href={`/owner/requests/${requestId}/assign`}
                  className="mt-5 inline-block rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
                >
                  Propose a job time
                </Link>
              )}
              {request?.status === "operator_change_requested" && (
                <Link
                  href="/owner/jobs/confirm"
                  className="mt-5 inline-block rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
                >
                  Review the operator’s proposed time
                </Link>
              )}
            </>
          )}
          {feed.status === "closed" && (
            <p className="mt-5 rounded-lg bg-[#f6f8f4] p-4 text-sm text-[#718078]">
              This request is no longer available.
            </p>
          )}
          {message && (
            <p role="status" className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs text-[#52675a]">
              {message}
            </p>
          )}
        </section>
      </div>
    </OwnerShell>
  );
}
