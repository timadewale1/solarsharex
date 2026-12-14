"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { claimServiceRequest } from "@/lib/booking-actions";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";

type RequestRow = {
  id: string;
  serviceType?: string;
  location?: string;
  requestedDate?: string;
  hectares?: number;
  eligibleEquipmentIds: string[];
};
type EquipmentOption = { id: string; name?: string; type?: string; location?: string };

export default function OwnerRequests() {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [equipment, setEquipment] = useState<EquipmentOption[]>([]);
  const [selectedEquipment, setSelectedEquipment] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [claimedRequest, setClaimedRequest] = useState("");

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) {
      setMessage("Sign in to view available requests.");
      return;
    }
    const db = getFirebaseFirestore();
    const stopRequests = onSnapshot(
      query(
        collection(db, "ownerRequestFeeds"),
        where("ownerId", "==", uid),
        where("status", "==", "open"),
      ),
      (snapshot) => {
        const nextRows = snapshot.docs.map((item) => {
          const data = item.data();
          return {
            id: String(data.requestId ?? ""),
            serviceType: typeof data.serviceType === "string" ? data.serviceType : undefined,
            location: typeof data.location === "string" ? data.location : undefined,
            requestedDate: typeof data.requestedDate === "string" ? data.requestedDate : undefined,
            hectares: typeof data.hectares === "number" ? data.hectares : undefined,
            eligibleEquipmentIds: Array.isArray(data.eligibleEquipmentIds)
              ? data.eligibleEquipmentIds.filter((id): id is string => typeof id === "string")
              : [],
          };
        });
        setRows(nextRows);
      },
      (error) => {
        console.error("Could not load owner request feed", error);
        setMessage("We couldn’t load requests for your equipment. Please refresh and try again.");
      },
    );
    const stopEquipment = onSnapshot(
      query(collection(db, "equipment"), where("ownerId", "==", uid)),
      (snapshot) => {
        setEquipment(
          snapshot.docs.map((item) => {
            const data = item.data();
            return {
              id: item.id,
              name: typeof data.name === "string" ? data.name : undefined,
              type: typeof data.type === "string" ? data.type : undefined,
              location: typeof data.location === "string" ? data.location : undefined,
            };
          }),
        );
      },
      (error) => {
        console.error("Could not load owner's equipment", error);
        setMessage("Your equipment list could not be loaded. Please refresh and try again.");
      },
    );
    return () => {
      stopRequests();
      stopEquipment();
    };
  }, []);

  useEffect(() => {
    setSelectedEquipment((current) => {
      const next = { ...current };
      for (const row of rows) {
        const available = row.eligibleEquipmentIds.filter((id) =>
          equipment.some((item) => item.id === id),
        );
        if (available.length === 1) next[row.id] = available[0];
        else if (!available.includes(next[row.id])) delete next[row.id];
      }
      return next;
    });
  }, [rows, equipment]);

  async function claim(row: RequestRow) {
    const equipmentId = selectedEquipment[row.id];
    if (!equipmentId) {
      setMessage("Choose the equipment you want to use for this request.");
      return;
    }
    setMessage("Claiming request…");
    setClaimedRequest("");
    try {
      const result = await claimServiceRequest(row.id, equipmentId);
      setMessage(
        `Request claimed. The final job total is ${new Intl.NumberFormat("en-NG", {
          style: "currency",
          currency: "NGN",
          maximumFractionDigits: 0,
        }).format(result.totalKobo / 100)}.`,
      );
      setClaimedRequest(row.id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : mapFirebaseErrorMessage(error, "callable"),
      );
    }
  }

  return (
    <OwnerShell title="Request queue" eyebrow="Available work">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Available work</p>
          <h2 className="mt-1 text-2xl font-extrabold">Nearby work, ready to claim</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Requests appear here only when nearby equipment can perform the work.
          </p>
        </div>
        {message && (
          <p role="status" className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
            {message}
          </p>
        )}
        {claimedRequest && (
          <Link
            href={`/owner/requests/${claimedRequest}/assign`}
            className="inline-block rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
          >
            Propose a job time
          </Link>
        )}
        <div className="space-y-4">
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
              No open requests right now. Check back shortly.
            </div>
          ) : (
            rows.map((row) => {
              const matchingEquipment = equipment.filter((item) =>
                row.eligibleEquipmentIds.includes(item.id),
              );
              return (
                <article key={row.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
                  <span className="rounded-full bg-[#e7f3e6] px-2.5 py-1 text-[10px] font-bold uppercase text-[#28743b]">
                    Broadcast
                  </span>
                  <h3 className="mt-3 text-lg font-extrabold">
                    {row.serviceType || "Service"} request
                  </h3>
                  <p className="mt-1 text-sm text-[#5e7065]">
                    {row.location || "Location to be confirmed"}
                  </p>
                  <p className="mt-1 text-xs text-[#718078]">
                    {row.hectares ? `${row.hectares} hectares · ` : ""}
                    Requested date: {row.requestedDate || "Flexible"}
                  </p>
                  {matchingEquipment.length > 1 && (
                    <label className="mt-4 block max-w-lg text-xs font-bold">
                      Choose equipment for this request
                      <select
                        value={selectedEquipment[row.id] ?? ""}
                        onChange={(event) =>
                          setSelectedEquipment((current) => ({
                            ...current,
                            [row.id]: event.target.value,
                          }))
                        }
                        className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
                      >
                        <option value="">Select equipment</option>
                        {matchingEquipment.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name || item.type || "Equipment"}
                            {item.location ? ` · ${item.location}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {matchingEquipment.length === 1 && (
                    <p className="mt-3 text-xs text-[#718078]">
                      Matched equipment:{" "}
                      <strong>{matchingEquipment[0].name || matchingEquipment[0].type}</strong>
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Link
                      href={`/owner/requests/${row.id}`}
                      className="rounded-lg border border-[#dce6dc] px-4 py-2 text-xs font-bold"
                    >
                      View details
                    </Link>
                    <PendingActionButton
                      type="button"
                      onClick={() => claim(row)}
                      pendingLabel="Claiming request…"
                      disabled={!selectedEquipment[row.id]}
                      className="rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Claim request
                    </PendingActionButton>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </OwnerShell>
  );
}
