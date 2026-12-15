"use client";

import { useEffect, useRef } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { refreshBaanoolEquipmentTelemetry } from "@/lib/booking-actions";
import { startIoTPolling } from "@/lib/iot/poll-scheduler";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

export function IoTOwnerPoll() {
  const equipmentDevices = useRef<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    let stopEquipment = () => {};
    let stopPolling: (() => void) | undefined;

    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopEquipment();
      stopPolling?.();
      stopPolling = undefined;
      if (!user) {
        equipmentDevices.current = [];
        return;
      }

      const poll = async () => {
        if (!equipmentDevices.current.length) return;
        try {
          const token = await user.getIdToken();
          for (const device of equipmentDevices.current) {
            const response = await fetch("/api/iot/baanool", {
              method: "POST",
              headers: {
                authorization: `Bearer ${token}`,
                "content-type": "application/json",
              },
              body: JSON.stringify({ action: "refresh", equipmentName: device.name }),
            });
            const data = (await response.json()) as {
              telemetry?: Record<string, unknown>;
              requestId?: string;
              errorCode?: string;
            };
            if (!response.ok || !data.telemetry) {
              console.error("BAANOO background refresh failed", {
                ...(data.requestId ? { requestId: data.requestId } : {}),
                errorCode:
                  data.errorCode ?? (response.ok ? "missing_telemetry" : `http_${response.status}`),
              });
              continue;
            }

            const location = data.telemetry.location as
              { latitude: number; longitude: number } | undefined;
            let locationAddress = "";
            if (location) {
              try {
                const geocode = await fetch(
                  `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${location.latitude}&lon=${location.longitude}`,
                  { headers: { Accept: "application/json" } },
                );
                if (geocode.ok) {
                  locationAddress =
                    ((await geocode.json()) as { display_name?: string }).display_name || "";
                }
              } catch {
                locationAddress = "";
              }
            }

            await refreshBaanoolEquipmentTelemetry(device.id, {
              ...data.telemetry,
              locationAddress,
            });
          }
        } catch (error) {
          console.error("IoT background refresh failed", {
            errorCode: error instanceof Error ? "client_error" : "unknown_error",
          });
        }
      };

      stopEquipment = onSnapshot(
        query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", user.uid)),
        (snapshot) => {
          equipmentDevices.current = snapshot.docs
            .map((item) => {
              const data = item.data();
              return data.iotConnected === true && typeof data.iotDeviceName === "string"
                ? { id: item.id, name: data.iotDeviceName as string }
                : null;
            })
            .filter((device): device is { id: string; name: string } => Boolean(device));

          if (!equipmentDevices.current.length) {
            stopPolling?.();
            stopPolling = undefined;
            return;
          }
          if (!stopPolling) stopPolling = startIoTPolling(poll);
        },
        snapshotErrorHandler(
          'components/iot-owner-poll.tsx query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", user.uid))',
        ),
      );
    });

    return () => {
      stopAuth();
      stopEquipment();
      stopPolling?.();
    };
  }, []);

  return null;
}
