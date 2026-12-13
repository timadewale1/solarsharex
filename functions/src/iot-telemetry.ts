type TelemetryRecord = Record<string, unknown>;

export function getWorkSessionTransition(
  previousPowerState: unknown,
  nextPowerState: unknown,
): "start" | "stop" | null {
  if (previousPowerState === nextPowerState) return null;
  if (nextPowerState === "on") return "start";
  if (nextPowerState === "off") return "stop";
  return null;
}

export function calculateWorkSessionDurationSeconds(
  startedAtMs: number,
  endedAtMs: number,
): number {
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(endedAtMs)) return 0;
  return Math.max(0, Math.floor((endedAtMs - startedAtMs) / 1000));
}

export interface EquipmentTelemetryNotification {
  userIds: string[];
  title: string;
  body: string;
  type: "equipment_telemetry_changed";
  data: { equipmentId: string };
}

function isRecord(value: unknown): value is TelemetryRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getChangedTelemetryFields(previous: unknown, current: unknown): string[] {
  if (!isRecord(previous) || !isRecord(current)) return [];

  const previousLocation = isRecord(previous.location) ? previous.location : {};
  const currentLocation = isRecord(current.location) ? current.location : {};
  const fields: Array<[string, unknown, unknown]> = [
    ["status", previous.status, current.status],
    ["powerState", previous.powerState, current.powerState],
    ["acc", previous.acc, current.acc],
    ["gsmSignal", previous.gsmSignal, current.gsmSignal],
    ["latitude", previousLocation.latitude, currentLocation.latitude],
    ["longitude", previousLocation.longitude, currentLocation.longitude],
  ];

  return fields
    .filter(([, previousValue, currentValue]) => !Object.is(previousValue, currentValue))
    .map(([field]) => field);
}

export function getTelemetryNotificationDocumentId(eventId: string, userId: string): string {
  return `telemetry_${eventId.length}_${encodeURIComponent(eventId)}_${userId.length}_${encodeURIComponent(userId)}`;
}

export function buildEquipmentTelemetryNotification(input: {
  equipmentId: string;
  equipmentName: unknown;
  ownerId: unknown;
  operatorId: unknown;
  changedFields: string[];
}): EquipmentTelemetryNotification {
  const fieldLabels: Record<string, string> = {
    status: "device status",
    powerState: "equipment power",
    acc: "ACC",
    gsmSignal: "signal",
    latitude: "location",
    longitude: "location",
  };
  const labels = [
    ...new Set(input.changedFields.map((field) => fieldLabels[field]).filter(Boolean)),
  ];
  const userIds = [...new Set([input.ownerId, input.operatorId])].filter(
    (userId): userId is string => typeof userId === "string" && userId.length > 0,
  );
  const equipmentName =
    typeof input.equipmentName === "string" && input.equipmentName.trim()
      ? input.equipmentName.trim()
      : "Equipment";

  return {
    userIds,
    title: `${equipmentName} equipment update`,
    body: `Updated: ${labels.join(", ")}.`,
    type: "equipment_telemetry_changed",
    data: { equipmentId: input.equipmentId },
  };
}
