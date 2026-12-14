"use client";
import { useEffect, useState } from "react";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { signAssignmentAgreement, generateAssignmentAgreementPdf } from "@/lib/booking-actions";

type AgreementItem = {
  id: string;
  equipmentId: string;
  ownerId: string;
  equipmentName: string;
  ownerName: string;
  operatorSharePercent?: number;
  status?: string;
  locked?: boolean;
};

export default function OperatorAgreements() {
  const [items, setItems] = useState<AgreementItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [msg, setMsg] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");

  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    let active = true;
    const db = getFirebaseFirestore();
    const stop = onSnapshot(
      query(collection(db, "assignmentAgreements"), where("operatorId", "==", uid)),
      async (snapshot) => {
        const rows = await Promise.all(
          snapshot.docs.map(async (agreementDoc) => {
            const agreement = agreementDoc.data();
            const [equipment, owner] = await Promise.all([
              getDoc(doc(db, "equipment", String(agreement.equipmentId || ""))).catch(() => null),
              getDoc(doc(db, "users", String(agreement.ownerId || ""))).catch(() => null),
            ]);
            const ownerData = owner?.data();
            return {
              id: agreementDoc.id,
              equipmentId: String(agreement.equipmentId || ""),
              ownerId: String(agreement.ownerId || ""),
              equipmentName: String(equipment?.data()?.name || "Equipment"),
              ownerName: String(ownerData?.fullName || ownerData?.displayName || "Asset owner"),
              operatorSharePercent: Number(agreement.operatorSharePercent ?? 0),
              status: String(agreement.status || "sent"),
              locked: Boolean(agreement.locked),
            };
          }),
        );
        if (!active) return;
        setItems(rows);
        setSelectedId((current) =>
          rows.some((item) => item.id === current) ? current : rows[0]?.id || "",
        );
      },
      () => setItems([]),
    );
    return () => {
      active = false;
      stop();
    };
  }, []);

  const selected = items.find((item) => item.id === selectedId);

  async function sign() {
    if (!selectedId) return;
    try {
      await signAssignmentAgreement(selectedId);
      setMsg("Your signature has been recorded.");
    } catch {
      setMsg("This agreement could not be signed. Refresh and try again.");
    }
  }

  async function pdf() {
    if (!selectedId) return;
    try {
      const result = await generateAssignmentAgreementPdf(selectedId);
      setPdfUrl(result.downloadUrl);
      setMsg("Agreement document is ready.");
    } catch {
      setMsg("Agreement document is not available right now.");
    }
  }

  return (
    <OperatorShell title="Agreements" eyebrow="Assignment agreements">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold">Equipment agreements</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Review the owner’s terms and sign to confirm your share.
          </p>
        </div>
        {items.length ? (
          <>
            <section aria-label="Your agreements" className="space-y-2">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selectedId === item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setPdfUrl("");
                    setMsg("");
                  }}
                  className={`block w-full rounded-xl border p-4 text-left transition ${selectedId === item.id ? "border-[#2d8242] bg-[#eef5ed]" : "border-[#dce6dc] bg-white hover:border-[#8ebd91]"}`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold">{item.equipmentName}</span>
                    <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold capitalize text-[#52675a]">
                      {item.locked ? "Active" : item.status?.replaceAll("_", " ")}
                    </span>
                  </span>
                  <span className="mt-1 block text-xs text-[#718078]">
                    Owner: {item.ownerName} · Your share: {item.operatorSharePercent}%
                  </span>
                </button>
              ))}
            </section>
            {selected && (
              <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
                <h3 className="text-lg font-extrabold">{selected.equipmentName}</h3>
                <p className="mt-1 text-sm text-[#718078]">Agreement with {selected.ownerName}</p>
                <p className="mt-4 text-sm">
                  Your share: <strong>{selected.operatorSharePercent}%</strong>
                </p>
                <p className="mt-2 text-xs text-[#718078]">
                  {selected.locked
                    ? "Both parties signed. These terms are active."
                    : selected.status === "owner_signed"
                      ? "The owner signed. Your signature will activate these terms."
                      : "Review the terms and sign to confirm your agreement."}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <PendingActionButton
                    type="button"
                    disabled={selected.locked}
                    onClick={sign}
                    pendingLabel="Signing agreement…"
                    className="rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed"
                  >
                    {selected.locked ? "Agreement active" : "Sign agreement"}
                  </PendingActionButton>
                  <PendingActionButton
                    type="button"
                    onClick={pdf}
                    pendingLabel="Preparing document…"
                    className="rounded-lg border border-[#dce6dc] px-4 py-2 text-xs font-bold"
                  >
                    Prepare document
                  </PendingActionButton>
                  {pdfUrl && (
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-[#dce6dc] px-4 py-2 text-xs font-bold"
                    >
                      Open document
                    </a>
                  )}
                </div>
                {msg && <p role="status" className="mt-4 text-xs font-semibold text-[#28743b]">{msg}</p>}
              </section>
            )}
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
            No equipment agreements yet. Agreements sent by owners will appear here.
          </p>
        )}
      </div>
    </OperatorShell>
  );
}
