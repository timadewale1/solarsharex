"use client";
import { useState } from "react";
import { getMessaging, getToken } from "firebase/messaging";
import { getFirebaseApp } from "@/lib/firebase/client";
import { registerNotificationToken } from "@/lib/booking-actions";
import { PendingActionButton } from "@/components/pending-actions";
export function NotificationPermission() {
  const [state, setState] = useState("");
  async function enable() {
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setState("Browser notifications are not supported.");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState("Notifications remain disabled.");
        return;
      }
      if (!process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) {
        setState(
          "Web push is not configured yet. Ask an administrator to set the Firebase VAPID key.",
        );
        return;
      }
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
      const token = await getToken(getMessaging(getFirebaseApp()), {
        vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
        serviceWorkerRegistration: registration,
      });
      if (!token) throw Error();
      await registerNotificationToken(token);
      setState("Notifications enabled.");
    } catch {
      setState("We couldn’t enable notifications right now. Please try again later.");
    }
  }
  return (
    <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
      <h3 className="font-extrabold">Push notifications</h3>
      <p className="mt-1 text-xs text-[#718078]">
        Get alerts for requests, invitations, schedule changes, and maintenance.
      </p>
      <PendingActionButton
        type="button"
        onClick={enable}
        pendingLabel="Enabling notifications…"
        className="mt-4 rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white"
      >
        Enable notifications
      </PendingActionButton>
      {state && (
        <p role="status" className="mt-3 text-xs text-[#52675a]">
          {state}
        </p>
      )}
    </div>
  );
}
