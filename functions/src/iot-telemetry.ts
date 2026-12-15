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

function getValidCoordinates(location: unknown): { latitude: number; longitude: number } | null {
  if (!isRecord(location)) return null;
  const { latitude, longitude } = location;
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
    return null;
  }
  return { latitude, longitude };
}

function getDistanceInMeters(
  first: { latitude: number; longitude: number },
  second: { latitude: number; longitude: number },
): number {
  const earthRadiusMeters = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.latitude)) *
      Math.cos(toRadians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
}

export function getChangedTelemetryFields(previous: unknown, current: unknown): string[] {
  if (!isRecord(previous) || !isRecord(current)) return [];

  const fields: Array<[string, unknown, unknown]> = [
    ["status", previous.status, current.status],
    ["powerState", previous.powerState, current.powerState],
    ["acc", previous.acc, current.acc],
    ["gsmSignal", previous.gsmSignal, current.gsmSignal],
  ];

  const changedFields = fields
    .filter(([, previousValue, currentValue]) => !Object.is(previousValue, currentValue))
    .map(([field]) => field);
  const previousCoordinates = getValidCoordinates(previous.location);
  const currentCoordinates = getValidCoordinates(current.location);
  if (
    previousCoordinates &&
    currentCoordinates &&
    getDistanceInMeters(previousCoordinates, currentCoordinates) >= 100
  ) {
    changedFields.push("latitude", "longitude");
  }
  return changedFields;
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
