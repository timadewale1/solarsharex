"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { assignEquipmentAndOperator } from "@/lib/booking-actions";

type EquipmentOption = {
  id: string;
  name?: string;
  model?: string;
  equipmentType?: string;
  availabilityStatus?: string;
  status?: string;
  location?: string;
  iotTelemetry?: { powerState?: string };
  operatorId?: string | null;
  operatorName?: string | null;
  ownerOperated?: boolean;
};
type RequestSummary = {
  serviceType?: string;
  location?: string;
  requestedDate?: string;
  equipmentId?: string;
  status?: string;
};

export default function AssignRequest() {
  const params = useParams<{ requestId: string }>();
  const [equipment, setEquipment] = useState<EquipmentOption[]>([]);
  const [request, setRequest] = useState<RequestSummary | null>(null);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState("");
  const [proposedDate, setProposedDate] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const stopRequest = onSnapshot(
      doc(getFirebaseFirestore(), "serviceRequests", params.requestId),
      (snapshot) => setRequest(snapshot.exists() ? (snapshot.data() as RequestSummary) : null),
      () => setRequest(null),
    );
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return stopRequest;

    const equipmentQuery = query(
      collection(getFirebaseFirestore(), "equipment"),
      where("ownerId", "==", uid),
    );

    const stopEquipment = onSnapshot(
      equipmentQuery,
      (snapshot) => {
        const rows = (
          snapshot.docs.map((doc) => ({
            id: doc.id,
            ...(doc.data() as Record<string, unknown>),
          })) as EquipmentOption[]
        ).filter(
          (item) => item.availabilityStatus !== "unavailable" && item.status !== "unavailable",
        );
        setEquipment(rows);
        setSelectedEquipmentId((current) => current || rows[0]?.id || "");
      },
      () => setEquipment([]),
    );

    return () => {
      stopRequest();
      stopEquipment();
    };
  }, [params.requestId]);

  useEffect(() => {
    if (request?.equipmentId) setSelectedEquipmentId(request.equipmentId);
  }, [request?.equipmentId]);

  const canSubmit = useMemo(
    () => Boolean(params.requestId && selectedEquipmentId && proposedDate),
    [params.requestId, proposedDate, selectedEquipmentId],
  );

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) {
      setStatus("Choose equipment and a proposed date.");
      return;
    }

    setStatus("Assigning…");
    try {
      const result = await assignEquipmentAndOperator({
        requestId: params.requestId,
        equipmentId: selectedEquipmentId,
        proposedDate,
      });
      setStatus("The equipment has been assigned.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Assignment failed. Confirm that you claimed this request and have permission.",
      );
    }
  }

  return (
    <OwnerShell title="Assign equipment">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/owner/requests" className="text-xs font-bold text-[#2d8242]">
          ← Back to request queue
        </Link>
        <PendingForm onSubmit={submit} className="rounded-xl border border-[#dce6dc] bg-white p-6">
          <h2 className="mt-2 text-2xl font-extrabold">Choose equipment</h2>
          <p className="mt-2 text-sm text-[#718078]">
            {request
              ? `${request.serviceType || "Farm service"} · ${request.location || "Location pending"}`
              : "Loading service request…"}
          </p>
          {request?.requestedDate && (
            <p className="mt-1 text-xs text-[#718078]">Requested for {request.requestedDate}</p>
          )}

          <label className="mt-6 block text-xs font-bold">
            Equipment
            <select
              value={selectedEquipmentId}
              onChange={(event) => setSelectedEquipmentId(event.target.value)}
              className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
              disabled={!equipment.length || Boolean(request?.equipmentId)}
            >
              {!equipment.length && <option value="">No equipment available</option>}
              {equipment.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name || item.model || item.equipmentType || "Equipment"}
                  {item.location ? ` · ${item.location}` : ""}
                  {item.iotTelemetry?.powerState ? ` · Power ${item.iotTelemetry.powerState}` : ""}
                </option>
              ))}
            </select>
          </label>

          {selectedEquipmentId &&
            (() => {
              const selected = equipment.find((item) => item.id === selectedEquipmentId);
              return selected ? (
                <p className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs text-[#52675a]">
                  <strong>Operator:</strong>{" "}
                  {selected.ownerOperated
                    ? "No operator — owner-operated equipment"
                    : selected.operatorName || "The equipment's approved operator"}
                </p>
              ) : null;
            })()}

          <label className="mt-4 block text-xs font-bold">
            Proposed date and time
            <input
              required
              value={proposedDate}
              onChange={(event) => setProposedDate(event.target.value)}
              type="datetime-local"
              className="mt-2 w-full rounded-lg border p-3 text-sm"
            />
          </label>

          {status && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {status}
            </p>
          )}

          <PendingSubmitButton
            pendingLabel="Assigning equipment…"
            disabled={!canSubmit}
            className="mt-5 rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#8aa18c]"
          >
            Assign equipment
          </PendingSubmitButton>
        </PendingForm>
      </div>
    </OwnerShell>
  );
}
