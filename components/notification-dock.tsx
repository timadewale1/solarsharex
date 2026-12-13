"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
export function NotificationDock() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(
        collection(getFirebaseFirestore(), "notifications"),
        where("userId", "==", uid),
        where("read", "==", false),
      ),
      (s) => setN(s.size),
    );
  }, []);
  return (
    <Link
      href="/notifications"
      aria-label="Notifications"
      className="fixed right-4 top-4 z-[60] flex h-9 w-9 items-center justify-center rounded-full border border-[#dce6dc] bg-white text-lg text-[#173c2b] shadow-sm"
    >
      ♢
      {n > 0 && (
        <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d94b3d] px-1 text-[10px] font-bold text-white">
          {n}
        </span>
      )}
    </Link>
  );
}
