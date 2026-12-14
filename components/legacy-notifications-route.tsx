"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getRoleNotificationsPath } from "@/lib/notifications";
import { getFirebaseUserRole } from "@/lib/firebase/user-role";
import { NotificationCenter } from "@/components/notification-center";
import { NotificationPermission } from "@/components/notification-permission";

export function LegacyNotificationsRoute() {
  const router = useRouter();
  const [standalone, setStandalone] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let authEvent = 0;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      if (!active) return;
      const currentEvent = ++authEvent;
      setChecking(true);
      setError("");
      if (!user) {
        setChecking(false);
        setStandalone(false);
        return;
      }

      void getFirebaseUserRole(user)
        .then((role) => {
          if (!active || currentEvent !== authEvent) return;
          const path = getRoleNotificationsPath(role);
          if (path) {
            router.replace(path);
          } else {
            setStandalone(true);
          }
          setChecking(false);
        })
        .catch((cause: unknown) => {
          if (!active || currentEvent !== authEvent) return;
          console.error("Could not resolve notification workspace", cause);
          setError("Unable to open notifications.");
          setChecking(false);
        });
    });
    return () => {
      active = false;
      stopAuth();
    };
  }, [router]);

  if (checking)
    return (
      <p role="status" className="p-8 text-center text-sm">
        Loading notifications…
      </p>
    );
  if (error)
    return (
      <p role="status" className="p-8 text-center text-sm">
        {error}
      </p>
    );
  if (!standalone) return null;

  return (
    <main className="min-h-screen bg-[#f6f8f4] p-4 font-[Montserrat,Arial,sans-serif] text-[#14241c] sm:p-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <p className="text-xs text-[#718078]">Notifications</p>
          <h1 className="mt-1 text-2xl font-extrabold">Updates and alerts</h1>
        </div>
        <NotificationPermission />
        <NotificationCenter />
      </div>
    </main>
  );
}
