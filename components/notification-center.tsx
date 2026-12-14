"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where, orderBy, limit } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { markNotificationRead } from "@/lib/booking-actions";
import { PendingActionButton } from "@/components/pending-actions";
export function NotificationCenter() {
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [role, setRole] = useState("");
  useEffect(() => {
    const auth = getFirebaseAuth();
    let stopNotifications: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopNotifications?.();
      if (!user) {
        setItems([]);
        setRole("");
        return;
      }
      void user
        .getIdTokenResult()
        .then((result) => {
          const currentRole = result.claims.role;
          setRole(typeof currentRole === "string" ? currentRole : "");
        })
        .catch((error) => {
          console.error("Could not read notification recipient role", error);
          setRole("");
        });
      stopNotifications = onSnapshot(
        query(
          collection(getFirebaseFirestore(), "notifications"),
          where("userId", "==", user.uid),
          orderBy("createdAt", "desc"),
          limit(20),
        ),
        (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => setMsg("Unable to load notifications."),
      );
    });
    return () => {
      stopAuth();
      stopNotifications?.();
    };
  }, []);
  function getRequestHref(item: any) {
    if (item.type === "service_request_broadcast") return `/owner/requests/${item.requestId}`;
    if (role === "operator") return `/operator/jobs/${item.requestId}`;
    if (role === "asset_owner") return `/owner/requests/${item.requestId}`;
    if (role === "booking_agent" && item.type === "service_request_verified")
      return `/booking/payments/${item.requestId}`;
    if (role === "booking_agent") return `/booking/requests/${item.requestId}`;
    return "/";
  }
  async function read(id: string) {
    try {
      await markNotificationRead(id);
    } catch {
      setMsg("Could not update notification.");
    }
  }
  return (
    <div className="space-y-2">
      {msg && <p className="text-xs text-[#8f641a]">{msg}</p>}
      {items.length ? (
        items.map((i) => (
          <div
            key={i.id}
            className={`rounded-lg border p-3 ${i.read ? "border-[#dce6dc] bg-white" : "border-[#b7d6bb] bg-[#eef5ed]"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold">{i.title || "SolarShareX update"}</p>
                <p className="mt-1 text-[11px] text-[#718078]">{i.body}</p>
                {i.requestId && (
                  <Link
                    href={getRequestHref(i)}
                    className="mt-2 inline-block text-[10px] font-bold text-[#28743b]"
                  >
                    Open related request →
                  </Link>
                )}
                {i.invitationId && (
                  <a
                    href="/operator/invitations"
                    className="mt-2 inline-block text-[10px] font-bold text-[#28743b]"
                  >
                    Open invitation →
                  </a>
                )}
              </div>
              {!i.read && (
                <PendingActionButton
                  type="button"
                  onClick={() => read(i.id)}
                  pendingLabel="Marking read…"
                  className="shrink-0 text-[10px] font-bold text-[#28743b]"
                >
                  Mark read
                </PendingActionButton>
              )}
            </div>
          </div>
        ))
      ) : (
        <p className="text-xs text-[#718078]">No new notifications.</p>
      )}
    </div>
  );
}
