"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { OperatorInvitationMessageThread } from "@/components/operator-invitation-message-thread";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function Invitations() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "operatorInvitations"), where("ownerId", "==", uid)),
      (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/owner/invitations/page.tsx query(collection(getFirebaseFirestore(), "operatorInvitations"), where("ownerId", "==", uid))',
      ),
    );
  }, []);
  return (
    <OwnerShell title="Invitations">
      <div className="space-y-5">
        <h2 className="text-2xl font-extrabold">Operator invitations</h2>
        <p className="text-sm text-[#718078]">
          Track every invitation sent from your equipment portfolio.
        </p>
        {items.length ? (
          items.map((i) => (
            <article key={i.id} className="rounded-xl border border-[#dce6dc] bg-white p-5">
              <div className="flex justify-between">
                <div>
                  <p className="text-sm font-extrabold">
                    {i.equipmentName || "Equipment assignment"}
                  </p>
                  <p className="mt-1 text-xs text-[#718078]">
                    Operator: {i.operatorName || "Selected operator"}
                  </p>
                </div>
                <span className="rounded-full bg-[#eef5ed] px-2 py-1 text-[10px] font-bold text-[#28743b]">
                  {i.status}
                </span>
              </div>
              {i.status === "accepted" && (
                <>
                  {i.operatorId && i.external && (
                    <p className="mt-3 rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
                      This invite-only operator will not appear in the public marketplace until
                      verified.
                    </p>
                  )}
                  <OperatorInvitationMessageThread invitationId={i.id} />
                  <Link
                    href={`/owner/agreements?invitation=${encodeURIComponent(i.id)}`}
                    className="mt-4 inline-block rounded-lg bg-[#2d8242] px-4 py-2.5 text-xs font-bold text-white"
                  >
                    Create or review agreement
                  </Link>
                </>
              )}
            </article>
          ))
        ) : (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            No invitations sent yet.
          </p>
        )}
      </div>
    </OwnerShell>
  );
}
