"use client";

import { useEffect } from "react";
import { getMessaging, isSupported, onMessage } from "firebase/messaging";
import { getFirebaseApp, getFirebaseAuth } from "@/lib/firebase/client";
import { onAuthStateChanged } from "firebase/auth";

export function ForegroundNotifications() {
  useEffect(() => {
    let stopMessage = () => {};
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopMessage();
      if (!user) return;
      void isSupported().then((supported) => {
        if (!supported) return;
        const messaging = getMessaging(getFirebaseApp());
        stopMessage = onMessage(messaging, (payload) => {
          if (Notification.permission !== "granted") return;
          const title = payload.notification?.title || payload.data?.title || "SolarShareX update";
          const body = payload.notification?.body || payload.data?.body || "";
          const link =
            payload.data?.link ||
            (payload.data?.requestId
              ? "/owner/requests"
              : payload.data?.invitationId
                ? "/operator/invitations"
                : "/notifications");
          const notification = new Notification(title, {
            body,
            data: { link },
          });
          notification.onclick = () => {
            window.focus();
            window.location.assign(link);
            notification.close();
          };
        });
      });
    });
    return () => {
      stopAuth();
      stopMessage();
    };
  }, []);

  return null;
}
