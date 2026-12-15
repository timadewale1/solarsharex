import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { calculateWorkSessionDurationSeconds, getWorkSessionTransition } from "./iot-telemetry";

export type BaanoolTelemetryUpdate = {
  nextPowerState: "on" | "off" | "unknown";
  observedAt: Date;
  equipmentUpdates: Record<string, unknown>;
  nowAddress: string;
  latitude: number;
  longitude: number;
};

export async function persistBaanoolEquipmentTelemetry(
  db: Firestore,
  equipmentId: string,
  expectedOwnerId: string,
  telemetry: BaanoolTelemetryUpdate,
): Promise<boolean> {
  const ref = db.doc(`equipment/${equipmentId}`);
  const observedTimestamp = Timestamp.fromDate(telemetry.observedAt);

  await db.runTransaction(async (transaction) => {
    const currentSnapshot = await transaction.get(ref);
    if (!currentSnapshot.exists || currentSnapshot.data()?.ownerId !== expectedOwnerId) {
      throw new HttpsError(
        "permission-denied",
        "This equipment is not owned by the expected owner.",
      );
    }

    const previousPowerState = currentSnapshot.data()?.iotTelemetry?.powerState ?? "unknown";
    const transition = getWorkSessionTransition(previousPowerState, telemetry.nextPowerState);
    const openLogs = transition
      ? await transaction.get(ref.collection("workLogs").where("endedAt", "==", null))
      : null;
    const activeRequests =
      transition === "start"
        ? await transaction.get(
            db.collection("serviceRequests").where("equipmentId", "==", equipmentId),
          )
        : null;

    transaction.update(ref, telemetry.equipmentUpdates);
    if (!transition || !openLogs) return;

    for (const openLog of openLogs.docs) {
      const startedAt = openLog.data().startedAt as Timestamp | undefined;
      const startedAtMs = startedAt?.toMillis?.() ?? telemetry.observedAt.getTime();
      const durationSeconds = calculateWorkSessionDurationSeconds(
        startedAtMs,
        telemetry.observedAt.getTime(),
      );
      transaction.update(openLog.ref, {
        endedAt: observedTimestamp,
        endLocation: telemetry.nowAddress,
        endLatitude: telemetry.latitude,
        endLongitude: telemetry.longitude,
        durationSeconds,
        durationMinutes: Math.ceil(durationSeconds / 60),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (transition !== "start") return;
    const activeRequest = (activeRequests?.docs ?? [])
      .map((item) => ({ id: item.id, ...item.data() }) as Record<string, unknown> & { id: string })
      .find((item) =>
        ["confirmed", "en_route", "in_progress", "operator_assigned"].includes(String(item.status)),
      );
    const logRef = ref.collection("workLogs").doc();
    transaction.create(logRef, {
      logId: logRef.id,
      equipmentId,
      ownerId: expectedOwnerId,
      startedAt: observedTimestamp,
      endedAt: null,
      startLocation: telemetry.nowAddress,
      startLatitude: telemetry.latitude,
      startLongitude: telemetry.longitude,
      durationSeconds: null,
      durationMinutes: null,
      requestId: activeRequest?.id ?? null,
      operatorId:
        typeof activeRequest?.assignedOperatorId === "string"
          ? activeRequest.assignedOperatorId
          : null,
      operatorName:
        typeof activeRequest?.assignedOperatorName === "string"
          ? activeRequest.assignedOperatorName
          : null,
      serviceType:
        typeof activeRequest?.serviceType === "string" ? activeRequest.serviceType : null,
      workLocation: typeof activeRequest?.location === "string" ? activeRequest.location : null,
      isJobSession: Boolean(activeRequest),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return true;
}
