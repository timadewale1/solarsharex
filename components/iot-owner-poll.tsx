"use client";

import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { refreshBaanoolEquipmentTelemetry } from "@/lib/booking-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

const geocodeRetryIntervalMs = 15 * 60 * 1000;

type GeocodeAttempt = {
  coordinateKey: string;
  attemptedAt: number;
  status: "pending" | "succeeded" | "failed";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function IoTOwnerPoll() {
  useEffect(() => {
    let active = true;
    let currentUserId: string | undefined;
    let stopEquipment = () => {};
    const attempts = new Map<string, GeocodeAttempt>();
    const latestCoordinateKeys = new Map<string, string>();
    const latestTelemetryByEquipment = new Map<string, Record<string, unknown>>();
    const controllers = new Set<AbortController>();

    const abortLookups = () => {
      for (const controller of controllers) controller.abort();
      controllers.clear();
    };

    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopEquipment();
      abortLookups();
      attempts.clear();
      latestCoordinateKeys.clear();
      latestTelemetryByEquipment.clear();
      currentUserId = user?.uid;
      if (!user) return;

      stopEquipment = onSnapshot(
        query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", user.uid)),
        (snapshot) => {
          const seenEquipment = new Set<string>();
          for (const item of snapshot.docs) {
            const equipment = item.data();
            if (equipment.iotConnected !== true) continue;

            const equipmentId = item.id;
            seenEquipment.add(equipmentId);
            const telemetry = isRecord(equipment.iotTelemetry) ? equipment.iotTelemetry : undefined;
            const location =
              telemetry && isRecord(telemetry.location) ? telemetry.location : undefined;
            const latitude = location?.latitude;
            const longitude = location?.longitude;
            if (
              typeof latitude !== "number" ||
              !Number.isFinite(latitude) ||
              latitude < -90 ||
              latitude > 90 ||
              typeof longitude !== "number" ||
              !Number.isFinite(longitude) ||
              longitude < -180 ||
              longitude > 180
            ) {
              latestCoordinateKeys.delete(equipmentId);
              latestTelemetryByEquipment.delete(equipmentId);
              attempts.delete(equipmentId);
              continue;
            }

            const coordinateKey = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
            latestCoordinateKeys.set(equipmentId, coordinateKey);
            if (
              typeof equipment.location !== "string" ||
              !/^IoT location\s*\(/i.test(equipment.location)
            ) {
              latestTelemetryByEquipment.delete(equipmentId);
              attempts.delete(equipmentId);
              continue;
            }
            if (!telemetry) {
              latestTelemetryByEquipment.delete(equipmentId);
              attempts.delete(equipmentId);
              continue;
            }
            latestTelemetryByEquipment.set(equipmentId, telemetry);

            const previousAttempt = attempts.get(equipmentId);
            if (
              previousAttempt?.coordinateKey === coordinateKey &&
              (previousAttempt.status !== "failed" ||
                Date.now() - previousAttempt.attemptedAt < geocodeRetryIntervalMs)
            ) {
              continue;
            }

            const attempt: GeocodeAttempt = {
              coordinateKey,
              attemptedAt: Date.now(),
              status: "pending",
            };
            attempts.set(equipmentId, attempt);
            const controller = new AbortController();
            controllers.add(controller);
            const userId = user.uid;
            const geocodeUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude.toFixed(5)}&lon=${longitude.toFixed(5)}`;

            void (async () => {
              try {
                const response = await fetch(geocodeUrl, {
                  headers: { Accept: "application/json" },
                  signal: controller.signal,
                });
                if (!response.ok) throw new Error("Reverse geocoding failed.");
                const result = (await response.json()) as { display_name?: unknown };
                if (typeof result.display_name !== "string" || !result.display_name.trim()) {
                  throw new Error("Reverse geocoding returned no address.");
                }
                const latestTelemetry = latestTelemetryByEquipment.get(equipmentId);
                if (
                  !active ||
                  currentUserId !== userId ||
                  latestCoordinateKeys.get(equipmentId) !== coordinateKey ||
                  !latestTelemetry ||
                  attempts.get(equipmentId) !== attempt
                ) {
                  return;
                }

                await refreshBaanoolEquipmentTelemetry(equipmentId, {
                  ...latestTelemetry,
                  locationAddress: result.display_name.trim(),
                });
                attempt.status = "succeeded";
              } catch {
                if (active && currentUserId === userId && !controller.signal.aborted) {
                  attempt.status = "failed";
                  attempt.attemptedAt = Date.now();
                  console.error("IoT location geocode failed", {
                    equipmentId,
                    errorCode: "geocode_failed",
                  });
                }
              } finally {
                controllers.delete(controller);
              }
            })();
          }

          for (const equipmentId of latestCoordinateKeys.keys()) {
            if (!seenEquipment.has(equipmentId)) {
              latestCoordinateKeys.delete(equipmentId);
              latestTelemetryByEquipment.delete(equipmentId);
              attempts.delete(equipmentId);
            }
          }
        },
        snapshotErrorHandler(
          'components/iot-owner-poll.tsx query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", user.uid))',
        ),
      );
    });

    return () => {
      active = false;
      currentUserId = undefined;
      stopAuth();
      stopEquipment();
      abortLookups();
      latestTelemetryByEquipment.clear();
    };
  }, []);

  return null;
}
