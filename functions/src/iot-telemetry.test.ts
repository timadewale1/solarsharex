import { describe, expect, it } from "vitest";
import {
  buildEquipmentTelemetryNotification,
  getChangedTelemetryFields,
  getTelemetryNotificationDocumentId,
  calculateWorkSessionDurationSeconds,
  getWorkSessionTransition,
} from "./iot-telemetry";

const previous = {
  status: "offline",
  powerState: "off",
  acc: "Turn off",
  gsmSignal: "Weak",
  location: { latitude: 7.5, longitude: 8.9 },
  observedAt: "2026-12-06T09:00:00.000Z",
  reportedAt: "2026-12-06 09:00:00",
};

describe("getWorkSessionTransition", () => {
  it("creates a distinct start and stop boundary for each observed power change", () => {
    expect(getWorkSessionTransition("off", "on")).toBe("start");
    expect(getWorkSessionTransition("on", "off")).toBe("stop");
    expect(getWorkSessionTransition("on", "on")).toBeNull();
  });
});

describe("calculateWorkSessionDurationSeconds", () => {
  it("keeps exact elapsed seconds instead of rounding runtime to minutes", () => {
    expect(calculateWorkSessionDurationSeconds(1_800_000_000_000, 1_800_000_090_000)).toBe(90);
  });

  it("does not report negative runtime when timestamps are out of order", () => {
    expect(calculateWorkSessionDurationSeconds(1_800_000_090_000, 1_800_000_000_000)).toBe(0);
  });
});

describe("getChangedTelemetryFields", () => {
  it("reports all changed state and coordinate fields in stable order", () => {
    expect(
      getChangedTelemetryFields(previous, {
        status: "online",
        powerState: "on",
        acc: "Turn on",
        gsmSignal: "Strong",
        location: { latitude: 7.6, longitude: 9 },
        observedAt: "2026-12-06T09:01:00.000Z",
        reportedAt: "2026-12-06 09:01:00",
      }),
    ).toEqual(["status", "powerState", "acc", "gsmSignal", "latitude", "longitude"]);
  });

  it("ignores changes to observation and report timestamps", () => {
    expect(
      getChangedTelemetryFields(previous, {
        ...previous,
        observedAt: "2026-12-06T09:01:00.000Z",
        reportedAt: "2026-12-06 09:01:00",
      }),
    ).toEqual([]);
  });

  it("ignores coordinate jitter below 100 meters", () => {
    expect(
      getChangedTelemetryFields(previous, {
        ...previous,
        status: "online",
        location: { latitude: 7.50001, longitude: 8.90001 },
      }),
    ).toEqual(["status"]);
  });

  it("reports movement at or above 100 meters", () => {
    const previousAtOrigin = { ...previous, location: { latitude: 0, longitude: 0 } };
    const latitudeDeltaAt100Meters = (100 / 6_371_000) * (180 / Math.PI);
    expect(
      getChangedTelemetryFields(previousAtOrigin, {
        ...previousAtOrigin,
        location: { latitude: latitudeDeltaAt100Meters, longitude: 0 },
      }),
    ).toEqual(["latitude", "longitude"]);
    expect(
      getChangedTelemetryFields(previous, {
        ...previous,
        location: { latitude: 7.501, longitude: 8.901 },
      }),
    ).toEqual(["latitude", "longitude"]);
  });

  it("ignores initial or invalid coordinate pairs", () => {
    expect(
      getChangedTelemetryFields(
        { ...previous, location: null },
        { ...previous, location: { latitude: 7.6, longitude: 9 } },
      ),
    ).toEqual([]);
    expect(
      getChangedTelemetryFields(previous, {
        ...previous,
        location: { latitude: 91, longitude: 9 },
      }),
    ).toEqual([]);
  });

  it("returns no changes when either telemetry snapshot is missing", () => {
    expect(getChangedTelemetryFields(undefined, previous)).toEqual([]);
    expect(getChangedTelemetryFields(previous, null)).toEqual([]);
  });

  it("treats malformed optional location data as missing without throwing", () => {
    expect(
      getChangedTelemetryFields(previous, {
        ...previous,
        location: null,
      }),
    ).toEqual([]);
  });

  it("builds one generic notification for the owner and assigned operator", () => {
    expect(
      buildEquipmentTelemetryNotification({
        equipmentId: "equipment-1",
        equipmentName: "Pump 1",
        ownerId: "owner-1",
        operatorId: "operator-1",
        changedFields: ["powerState", "latitude", "longitude"],
      }),
    ).toEqual({
      userIds: ["owner-1", "operator-1"],
      title: "Pump 1 equipment update",
      body: "Updated: equipment power, location.",
      type: "equipment_telemetry_changed",
      data: { equipmentId: "equipment-1" },
    });
  });

  it("omits invalid notification recipients", () => {
    expect(
      buildEquipmentTelemetryNotification({
        equipmentId: "equipment-1",
        equipmentName: "Pump 1",
        ownerId: 12,
        operatorId: "",
        changedFields: ["status"],
      }).userIds,
    ).toEqual([]);
  });

  it("creates a stable notification document ID safe for Firestore paths", () => {
    expect(getTelemetryNotificationDocumentId("event/1", "user/1")).toBe(
      "telemetry_7_event%2F1_6_user%2F1",
    );
  });
});
