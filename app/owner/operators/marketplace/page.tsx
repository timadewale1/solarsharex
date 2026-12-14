"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import {
  createExternalOperatorInvitation,
  getNearbyOperators,
  inviteOperator,
} from "@/lib/booking-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";

type Operator = {
  id: string;
  displayName?: string;
  fullName?: string;
  location?: string;
  services?: string | string[];
  experience?: string;
};

type Equipment = {
  id: string;
  name?: string;
  type?: string;
  location?: string;
  operatorId?: string | null;
  pendingInvitationId?: string | null;
};

export default function Marketplace() {
  const [people, setPeople] = useState<Operator[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [selected, setSelected] = useState("");
  const [msg, setMsg] = useState("");
  const [loadingOperators, setLoadingOperators] = useState(false);

  useEffect(() => {
    const db = getFirebaseFirestore();
    const requestedEquipmentId = new URLSearchParams(window.location.search).get("equipment") || "";
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    const equipmentStop = onSnapshot(
      query(collection(db, "equipment"), where("ownerId", "==", uid)),
      (snapshot) => {
        const rows = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<Equipment, "id">),
        }));
        setEquipment(rows);
        setSelected((current) =>
          rows.some((item) => item.id === current)
            ? current
            : rows.some((item) => item.id === requestedEquipmentId)
              ? requestedEquipmentId
              : (rows[0]?.id ?? ""),
        );
      },
      () => setMsg("Unable to load your equipment."),
    );
    return () => {
      equipmentStop();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!selected) {
      setPeople([]);
      setLoadingOperators(false);
      return () => {
        active = false;
      };
    }
    setLoadingOperators(true);
    setMsg("");
    getNearbyOperators(selected)
      .then((operators) => {
        if (active) setPeople(operators);
      })
      .catch((error) => {
        console.error("Could not load nearby operators", error);
        if (active) {
          setPeople([]);
          setMsg(
            error instanceof Error ? error.message : "Unable to load nearby verified operators.",
          );
        }
      })
      .finally(() => {
        if (active) setLoadingOperators(false);
      });
    return () => {
      active = false;
    };
  }, [selected]);

  async function invite(operatorId: string) {
    const selectedEquipment = equipment.find((item) => item.id === selected);
    if (!selectedEquipment) {
      setMsg("Select equipment first.");
      return;
    }
    try {
      setMsg("Sending invitation…");
      const result = await inviteOperator({ operatorId, equipmentId: selected });
      setMsg(`Invitation ${result.status}. The operator can accept it from their account.`);
    } catch (error) {
      setMsg(
        error instanceof Error
          ? error.message
          : "Could not invite this operator. Check the equipment assignment and try again.",
      );
    }
  }

  async function copyExternalInvitation() {
    const selectedEquipment = equipment.find((item) => item.id === selected);
    if (!selectedEquipment) {
      setMsg("Select equipment first.");
      return;
    }
    try {
      const result = await createExternalOperatorInvitation({
        equipmentId: selected,
        equipmentName: selectedEquipment.name || selectedEquipment.type || "Equipment",
        location: selectedEquipment.location,
      });
      const absoluteUrl = `${window.location.origin}${result.inviteUrl}`;
      await navigator.clipboard.writeText(absoluteUrl);
      setMsg("Invitation link copied. Send it to your operator.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not create an invitation.");
    }
  }

  return (
    <OwnerShell title="Operator marketplace" eyebrow="Find verified operators">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Operator marketplace</p>
          <h2 className="mt-1 text-2xl font-extrabold">Find an operator</h2>
        </div>
        <label className="block max-w-xl text-xs font-bold">
          Equipment assignment
          <select
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="mt-2 w-full rounded-lg border border-[#dce6dc] bg-white p-3 text-sm"
          >
            <option value="">Select equipment</option>
            {equipment.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name || item.type || "Equipment"}
                {item.operatorId
                  ? " · already assigned"
                  : item.pendingInvitationId
                    ? " · invitation pending"
                    : ""}
              </option>
            ))}
          </select>
        </label>
        {msg && (
          <p role="status" className="rounded-lg bg-[#eef5ed] p-3 text-xs text-[#52675a]">
            {msg}
          </p>
        )}
        <div className="flex flex-wrap gap-2 rounded-lg border border-[#dce6dc] bg-white p-4">
          <PendingActionButton
            type="button"
            onClick={copyExternalInvitation}
            pendingLabel="Creating invitation link…"
            disabled={
              !selected ||
              Boolean(
                equipment.find((item) => item.id === selected)?.operatorId ||
                equipment.find((item) => item.id === selected)?.pendingInvitationId,
              )
            }
            className="rounded-lg border border-[#2d8242] px-4 py-2.5 text-xs font-bold text-[#2d8242]"
          >
            Invite my own operator
          </PendingActionButton>
          <p className="self-center text-xs text-[#718078]">
            Copy a private signup link for an operator who is not yet on the platform.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {people.map((person) => (
            <article key={person.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <h3 className="text-sm font-extrabold">
                {person.displayName || person.fullName || "Verified operator"}
              </h3>
              <p className="mt-1 text-xs text-[#718078]">{person.location || "Nearby"}</p>
              <p className="mt-4 text-xs text-[#52675a]">
                {person.experience ||
                  (Array.isArray(person.services) ? person.services.join(", ") : person.services) ||
                  "Verified operator near this equipment"}
              </p>
              <PendingActionButton
                type="button"
                onClick={() => invite(person.id)}
                pendingLabel="Sending invitation…"
                disabled={
                  !selected ||
                  Boolean(
                    equipment.find((item) => item.id === selected)?.operatorId ||
                    equipment.find((item) => item.id === selected)?.pendingInvitationId,
                  )
                }
                className="mt-5 w-full rounded-lg bg-[#2d8242] px-3 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Invite to equipment
              </PendingActionButton>
            </article>
          ))}
        </div>
        {loadingOperators && (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
            Finding verified, available operators near this equipment…
          </p>
        )}
        {!loadingOperators && !people.length && (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
            No verified operators are available yet.
          </p>
        )}
      </div>
    </OwnerShell>
  );
}
