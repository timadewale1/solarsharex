"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
export function NotificationDock({ href }: { href: string }) {
  const [n, setN] = useState(0);
  const [unreadCountUnavailable, setUnreadCountUnavailable] = useState(false);
  useEffect(() => {
    let stopNotifications: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopNotifications?.();
      setN(0);
      setUnreadCountUnavailable(false);
      if (!user) return;
      stopNotifications = onSnapshot(
        query(
          collection(getFirebaseFirestore(), "notifications"),
          where("userId", "==", user.uid),
          where("read", "==", false),
        ),
        (snapshot) => setN(snapshot.size),
        (error) => {
          setN(0);
          setUnreadCountUnavailable(true);
          console.error("Could not load unread notification count", error);
        },
      );
    });
    return () => {
      stopAuth();
      stopNotifications?.();
    };
  }, []);
  const label = unreadCountUnavailable
    ? "Notifications, unread count unavailable"
    : n > 0
      ? `Notifications, ${n} unread`
      : "Notifications";
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#dce6dc] bg-white text-[#173c2b] shadow-sm hover:bg-[#eef5ed]"
    >
      <Bell size={18} aria-hidden="true" />
      {n > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#d94b3d] px-1 text-[10px] font-bold text-white"
        >
          {n}
        </span>
      )}
    </Link>
  );
}
