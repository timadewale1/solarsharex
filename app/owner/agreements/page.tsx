"use client";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import {
  createAssignmentAgreement,
  generateAssignmentAgreementPdf,
  getNearbyOperators,
  signAssignmentAgreement,
} from "@/lib/booking-actions";

type AgreementItem = {
  id: string;
  equipmentId?: string;
  operatorId?: string;
  operatorSharePercent?: number;
  status?: string;
};

type EquipmentOption = { id: string; name?: string; model?: string; equipmentType?: string };
type OperatorOption = { id: string; fullName?: string; location?: string };
type InvitationAgreementInfo = {
  equipmentId: string;
  equipmentName?: string;
  operatorId: string;
  operatorName?: string;
  status: string;
};

export default function Agreements() {
  const [items, setItems] = useState<AgreementItem[]>([]);
  const [equipment, setEquipment] = useState<EquipmentOption[]>([]);
  const [operators, setOperators] = useState<OperatorOption[]>([]);
  const [selectedAgreementId, setSelectedAgreementId] = useState("");
  const [selectedEquipmentId, setSelectedEquipmentId] = useState("");
  const [selectedOperatorId, setSelectedOperatorId] = useState("");
  const [invitationId, setInvitationId] = useState("");
  const [invitationInfo, setInvitationInfo] = useState<InvitationAgreementInfo | null>(null);
  const [sharePercent, setSharePercent] = useState("30");
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const selectedAgreement = items.find((item) => item.id === selectedAgreementId);
  const selectedEquipment = equipment.find((item) => item.id === selectedEquipmentId);
  const selectedOperator = operators.find((item) => item.id === selectedOperatorId);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("invitation");
    if (!id) return;
    setInvitationId(id);
    void getDoc(doc(getFirebaseFirestore(), "operatorInvitations", id))
      .then((snapshot) => {
        const data = snapshot.data();
        if (
          !snapshot.exists() ||
          data?.status !== "accepted" ||
          typeof data.equipmentId !== "string" ||
          typeof data.operatorId !== "string"
        ) {
          setMsg("Only an accepted operator invitation can start this agreement.");
          return;
        }
        const info: InvitationAgreementInfo = {
          equipmentId: data.equipmentId,
          equipmentName: data.equipmentName,
          operatorId: data.operatorId,
          operatorName: data.operatorName,
          status: data.status,
        };
        setInvitationInfo(info);
        setSelectedEquipmentId(info.equipmentId);
        setSelectedOperatorId(info.operatorId);
      })
      .catch(() => setMsg("Unable to load the accepted invitation."));
  }, []);

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;

    const agreementStop = onSnapshot(
      query(
        collection(getFirebaseFirestore(), "assignmentAgreements"),
        where("ownerId", "==", uid),
      ),
      (snapshot) => {
        const rows = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Record<string, unknown>),
        })) as AgreementItem[];
        setItems(rows);
        setSelectedAgreementId((current) => current || rows[0]?.id || "");
      },
      () => setItems([]),
    );

    const equipmentStop = onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid)),
      (snapshot) => {
        const rows = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Record<string, unknown>),
        })) as EquipmentOption[];
        setEquipment(rows);
        setSelectedEquipmentId((current) => current || rows[0]?.id || "");
      },
      () => setEquipment([]),
    );

    return () => {
      agreementStop();
      equipmentStop();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedEquipmentId) {
      setOperators([]);
      return () => {
        active = false;
      };
    }
    getNearbyOperators(selectedEquipmentId)
      .then((rows) => {
        if (!active) return;
        setOperators(rows);
        setSelectedOperatorId((current) =>
          rows.some((item) => item.id === current)
            ? current
            : invitationInfo?.operatorId || rows[0]?.id || "",
        );
      })
      .catch((error) => {
        console.error("Could not load nearby operators for agreement", error);
        if (active) {
          setOperators([]);
          setMsg(error instanceof Error ? error.message : "Unable to load nearby operators.");
        }
      });
    return () => {
      active = false;
    };
  }, [selectedEquipmentId, invitationInfo?.operatorId]);

  const canCreate = useMemo(
    () =>
      Boolean(
        selectedEquipmentId &&
        selectedOperatorId &&
        Number.isFinite(Number(sharePercent)) &&
        Number(sharePercent) >= 0 &&
        Number(sharePercent) <= 100,
      ),
    [selectedEquipmentId, selectedOperatorId, sharePercent],
  );

  async function create() {
    if (!canCreate) {
      setMsg("Choose equipment, operator, and a valid share percentage.");
      return;
    }

    try {
      const r = await createAssignmentAgreement({
        equipmentId: selectedEquipmentId,
        operatorId: selectedOperatorId,
        operatorSharePercent: Number(sharePercent),
        ...(invitationId ? { invitationId } : {}),
      });
      setSelectedAgreementId(r.agreementId);
      setMsg(
        `Agreement sent to ${selectedOperator?.fullName || invitationInfo?.operatorName || "the operator"}.`,
      );
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not create agreement.");
    }
  }

  async function pdf() {
    if (!selectedAgreementId) return setMsg("Select an agreement first.");
    try {
      const r = await generateAssignmentAgreementPdf(selectedAgreementId);
      setUrl(r.downloadUrl);
      setMsg("Agreement document is ready.");
    } catch {
      setMsg("Agreement document is not available right now.");
    }
  }

  async function sign() {
    if (!selectedAgreementId) return setMsg("Select an agreement first.");
    try {
      const r = await signAssignmentAgreement(selectedAgreementId);
      setMsg("Your signature has been recorded.");
    } catch {
      setMsg("Could not sign agreement.");
    }
  }

  return (
    <OwnerShell title="Assignment agreements">
      <div className="space-y-6">
        <h2 className="text-2xl font-extrabold">Operator agreements</h2>
        <section className="rounded-xl border border-[#c9ddcc] bg-[#eef5ed] p-5">
          <div className="grid gap-4 md:grid-cols-3">
            <label className="block text-xs font-bold">
              Equipment
              <select
                value={selectedEquipmentId}
                onChange={(event) => setSelectedEquipmentId(event.target.value)}
                className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
                disabled={!equipment.length || Boolean(invitationInfo)}
              >
                {!equipment.length && <option value="">No equipment</option>}
                {invitationInfo &&
                  !equipment.some((item) => item.id === invitationInfo.equipmentId) && (
                    <option value={invitationInfo.equipmentId}>
                      {invitationInfo.equipmentName || "Invited equipment"}
                    </option>
                  )}
                {equipment.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name || item.model || item.equipmentType || "Equipment"}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-bold">
              Operator
              <select
                value={selectedOperatorId}
                onChange={(event) => setSelectedOperatorId(event.target.value)}
                className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
                disabled={!operators.length || Boolean(invitationInfo)}
              >
                {!operators.length && <option value="">No operators</option>}
                {invitationInfo &&
                  !operators.some((item) => item.id === invitationInfo.operatorId) && (
                    <option value={invitationInfo.operatorId}>
                      {invitationInfo.operatorName || "Accepted private invitee"}
                    </option>
                  )}
                {operators.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName || "Verified operator"}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-bold">
              Operator share %
              <input
                type="number"
                min={0}
                max={100}
                value={sharePercent}
                onChange={(event) => setSharePercent(event.target.value)}
                className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <PendingActionButton
              type="button"
              onClick={create}
              pendingLabel="Creating agreement…"
              disabled={!canCreate}
              className="rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#8aa18c]"
            >
              Create agreement
            </PendingActionButton>
            <PendingActionButton
              type="button"
              onClick={pdf}
              pendingLabel="Preparing PDF…"
              disabled={!selectedAgreementId}
              className="rounded-lg border px-3 py-2 text-xs font-bold disabled:cursor-not-allowed"
            >
              Generate PDF
            </PendingActionButton>
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-[#173c2b] px-3 py-2 text-xs font-bold text-white"
              >
                Open PDF
              </a>
            )}
            <PendingActionButton
              type="button"
              onClick={sign}
              pendingLabel="Signing agreement…"
              disabled={!selectedAgreementId}
              className="rounded-lg border px-3 py-2 text-xs font-bold disabled:cursor-not-allowed"
            >
              Sign
            </PendingActionButton>
          </div>
          {selectedAgreement && (
            <p className="mt-3 text-xs text-[#718078]">
              Selected:{" "}
              {equipment.find((item) => item.id === selectedAgreement.equipmentId)?.name ||
                "Equipment"}{" "}
              ·{" "}
              {operators.find((item) => item.id === selectedAgreement.operatorId)?.fullName ||
                "Operator"}
            </p>
          )}
          {msg && <p className="mt-3 text-xs font-semibold text-[#28743b]">{msg}</p>}
        </section>

        <section className="space-y-3">
          {items.length ? (
            items.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedAgreementId(item.id)}
                className="block w-full rounded-xl border border-[#dce6dc] bg-white p-4 text-left"
              >
                <p className="text-sm font-bold">
                  {equipment.find((option) => option.id === item.equipmentId)?.name || "Equipment"}{" "}
                  ·{" "}
                  {operators.find((option) => option.id === item.operatorId)?.fullName ||
                    "Operator"}
                </p>
                <p className="mt-1 text-xs capitalize text-[#718078]">
                  {item.status || "pending"} · {item.operatorSharePercent ?? 0}% operator share
                </p>
              </button>
            ))
          ) : (
            <p className="text-sm text-[#718078]">No agreements recorded yet.</p>
          )}
        </section>
      </div>
    </OwnerShell>
  );
}
