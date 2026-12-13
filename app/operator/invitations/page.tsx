"use client";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { respondToOperatorInvitation } from "@/lib/booking-actions";
import { OperatorInvitationMessageThread } from "@/components/operator-invitation-message-thread";
export default function Invitations() {
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "operatorInvitations"),
        where("operatorId", "==", uid),
      ),
      (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    );
  }, []);
  async function respond(id: string, decision: "accepted" | "declined") {
    try {
      await respondToOperatorInvitation(id, decision);
      setMsg(`Invitation ${decision}.`);
    } catch {
      setMsg("This invitation is no longer available.");
    }
  }
  return (
    <OperatorShell title="Invitations">
      <div className="space-y-5">
        <h2 className="text-2xl font-extrabold">Equipment invitations</h2>
        {msg && <p className="rounded-lg bg-[#eef5ed] p-3 text-xs text-[#28743b]">{msg}</p>}
        {items.length ? (
          items.map((i) => (
            <article key={i.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <p className="text-sm font-extrabold">Equipment assignment invitation</p>
              <p className="mt-2 text-xs text-[#718078]">
                Equipment: {i.equipmentName || "Selected equipment"}
              </p>
              <p className="mt-1 text-xs text-[#718078]">
                From: {i.ownerName || "Equipment owner"}
              </p>
              <p className="mt-2 text-xs font-semibold capitalize text-[#28743b]">{i.status}</p>
              {i.status === "sent" ? (
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => void respond(i.id, "accepted")}
                    className="rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => void respond(i.id, "declined")}
                    className="rounded-lg border border-[#efcaca] px-4 py-2 text-xs font-bold text-[#b42318]"
                  >
                    Decline
                  </button>
                </div>
              ) : i.status === "accepted" ? (
                <>
                  <OperatorInvitationMessageThread invitationId={i.id} />
                  <a
                    href="/operator/agreements"
                    className="mt-4 inline-block text-xs font-bold text-[#2d8242]"
                  >
                    Review agreements →
                  </a>
                </>
              ) : null}
            </article>
          ))
        ) : (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            No pending invitations.
          </p>
        )}
      </div>
    </OperatorShell>
  );
}
