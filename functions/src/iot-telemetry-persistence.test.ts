import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const openLogsQuery = { kind: "open-logs" };
  const activeRequestsQuery = { kind: "active-requests" };
  const workLogRef = { id: "work-log-1" };
  const equipmentRef = {
    id: "equipment-1",
    collection: vi.fn(() => ({
      where: vi.fn(() => openLogsQuery),
      doc: vi.fn(() => workLogRef),
    })),
  };
  const transaction = {
    get: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  };
  const db = {
    doc: vi.fn(() => equipmentRef),
    collection: vi.fn(() => ({ where: vi.fn(() => activeRequestsQuery) })),
    runTransaction: vi.fn(
      async (callback: (transaction: typeof mocks.transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  };

  return { openLogsQuery, activeRequestsQuery, workLogRef, equipmentRef, transaction, db };
});

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { serverTimestamp: () => "server-time" },
  Timestamp: { fromDate: (date: Date) => ({ toMillis: () => date.getTime() }) },
}));
vi.mock("firebase-functions/v2/https", () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

import { persistBaanoolEquipmentTelemetry } from "./iot-telemetry-persistence";
import type { BaanoolTelemetryUpdate } from "./iot-telemetry-persistence";

describe("persistBaanoolEquipmentTelemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("preserves a readable address when the rounded coordinate key is unchanged", async () => {
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({
        ownerId: "owner-1",
        latitude: 7.531361,
        longitude: 8.999341,
        location: "Farm road (7.53136, 8.99934)",
        iotTelemetry: { powerState: "off" },
      }),
    });
    const telemetry: BaanoolTelemetryUpdate = {
      nextPowerState: "off",
      observedAt: new Date("2026-12-15T12:00:00Z"),
      equipmentUpdates: {
        latitude: 7.531364,
        longitude: 8.999344,
        location: "IoT location (7.531364, 8.999344)",
        iotTelemetry: { location: { latitude: 7.531364, longitude: 8.999344 } },
      },
      nowAddress: "IoT location (7.531364, 8.999344)",
      latitude: 7.531364,
      longitude: 8.999344,
    };

    await persistBaanoolEquipmentTelemetry(mocks.db as never, "equipment-1", "owner-1", telemetry);

    const updates = mocks.transaction.update.mock.calls[0][1] as Record<string, unknown>;
    expect(updates).not.toHaveProperty("location");
    expect(updates).toMatchObject({
      latitude: 7.531364,
      longitude: 8.999344,
      iotTelemetry: { location: { latitude: 7.531364, longitude: 8.999344 } },
    });
  });

  it("uses the fallback location when the rounded coordinate key changes", async () => {
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({
        ownerId: "owner-1",
        latitude: 7.531361,
        longitude: 8.999341,
        location: "Farm road (7.53136, 8.99934)",
        iotTelemetry: { powerState: "off" },
      }),
    });
    const telemetry: BaanoolTelemetryUpdate = {
      nextPowerState: "off",
      observedAt: new Date("2026-12-15T12:00:00Z"),
      equipmentUpdates: {
        latitude: 7.5314,
        longitude: 8.9994,
        location: "IoT location (7.531400, 8.999400)",
        iotTelemetry: { location: { latitude: 7.5314, longitude: 8.9994 } },
      },
      nowAddress: "IoT location (7.531400, 8.999400)",
      latitude: 7.5314,
      longitude: 8.9994,
    };

    await persistBaanoolEquipmentTelemetry(mocks.db as never, "equipment-1", "owner-1", telemetry);

    expect(mocks.transaction.update).toHaveBeenCalledWith(
      mocks.equipmentRef,
      expect.objectContaining({ location: "IoT location (7.531400, 8.999400)" }),
    );
  });

  it("uses the preserved human-readable address when starting a work log", async () => {
    mocks.transaction.get.mockImplementation(async (reference: unknown) => {
      if (reference === mocks.equipmentRef) {
        return {
          exists: true,
          data: () => ({
            ownerId: "owner-1",
            latitude: 7.531361,
            longitude: 8.999341,
            location: "Farm road (7.53136, 8.99934)",
            iotTelemetry: { powerState: "off" },
          }),
        };
      }
      if (reference === mocks.openLogsQuery || reference === mocks.activeRequestsQuery) {
        return { docs: [] };
      }
      throw new Error("Unexpected Firestore reference.");
    });
    const telemetry: BaanoolTelemetryUpdate = {
      nextPowerState: "on",
      observedAt: new Date("2026-12-15T12:00:00Z"),
      equipmentUpdates: {
        latitude: 7.531364,
        longitude: 8.999344,
        location: "IoT location (7.531364, 8.999344)",
        iotTelemetry: {
          location: { latitude: 7.531364, longitude: 8.999344 },
          powerState: "on",
        },
      },
      nowAddress: "IoT location (7.531364, 8.999344)",
      latitude: 7.531364,
      longitude: 8.999344,
    };

    await persistBaanoolEquipmentTelemetry(mocks.db as never, "equipment-1", "owner-1", telemetry);

    expect(mocks.transaction.create).toHaveBeenCalledWith(
      mocks.workLogRef,
      expect.objectContaining({ startLocation: "Farm road (7.53136, 8.99934)" }),
    );
  });
});
