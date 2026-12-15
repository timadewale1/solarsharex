import { beforeEach, describe, expect, it, vi } from "vitest";
import { error as logError, info as logInfo } from "firebase-functions/logger";

const mocks = vi.hoisted(() => {
  const scheduleState: { exists: boolean; status?: string } = { exists: false };
  const openLogsQuery = { kind: "open-logs" };
  const activeRequestsQuery = { kind: "active-requests" };
  const openLogRef = { id: "work-log-1" };
  const scheduleMarkerRef = { id: "schedule-marker" };
  const equipmentQuery = {
    where: vi.fn(() => equipmentQuery),
    get: vi.fn(),
    doc: vi.fn(() => equipmentRef),
  };
  const enqueueTask = vi.fn().mockResolvedValue(undefined);
  const taskQueue = vi.fn(() => ({ enqueue: enqueueTask }));
  const getIdTokenClient = vi.fn();
  const idTokenRequest = vi.fn();
  const profileRef = { get: vi.fn(), set: vi.fn() };
  const preferencesRef = { set: vi.fn() };
  const workspaceRef = { set: vi.fn() };
  const equipmentRef = {
    id: "equipment-1",
    create: vi.fn(),
    get: vi.fn(),
    collection: vi.fn(() => ({
      where: vi.fn(() => openLogsQuery),
      doc: vi.fn(() => openLogRef),
    })),
  };
  const transaction = {
    get: vi.fn(),
    update: vi.fn((reference, updates) => {
      if (reference === scheduleMarkerRef && typeof updates.status === "string") {
        scheduleState.status = updates.status;
      }
    }),
    create: vi.fn((reference, data) => {
      if (reference === scheduleMarkerRef) {
        scheduleState.exists = true;
        scheduleState.status = data.status;
      }
    }),
    set: vi.fn(),
  };
  const auth = {
    getUser: vi.fn().mockResolvedValue({ customClaims: {} }),
    setCustomUserClaims: vi.fn().mockResolvedValue(undefined),
  };
  const db = {
    doc: vi.fn((path: string) =>
      path === "users/user-1"
        ? profileRef
        : path === "users/user-1/preferences/workspace"
          ? workspaceRef
          : path.startsWith("scheduledBaanoolPolls/")
            ? scheduleMarkerRef
            : path.startsWith("equipment/")
              ? equipmentRef
              : preferencesRef,
    ),
    collection: vi.fn((name: string) =>
      name === "equipment"
        ? equipmentQuery
        : {
            doc: vi.fn(() => equipmentRef),
            where: vi.fn(() => activeRequestsQuery),
          },
    ),
    runTransaction: vi.fn((callback: (transaction: typeof mocks.transaction) => unknown) =>
      callback(transaction),
    ),
  };
  const functions = { taskQueue };
  return {
    openLogsQuery,
    activeRequestsQuery,
    openLogRef,
    scheduleState,
    scheduleMarkerRef,
    equipmentQuery,
    enqueueTask,
    taskQueue,
    functions,
    getIdTokenClient,
    idTokenRequest,
    profileRef,
    preferencesRef,
    workspaceRef,
    equipmentRef,
    transaction,
    auth,
    db,
  };
});

vi.mock("firebase-admin/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => mocks.auth }));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: vi.fn() },
  FieldValue: {
    delete: () => "delete-field",
    serverTimestamp: () => "server-time",
  },
  Timestamp: { fromDate: (date: Date) => ({ toMillis: () => date.getTime() }) },
  getFirestore: () => mocks.db,
}));
vi.mock("firebase-admin/messaging", () => ({ getMessaging: vi.fn() }));
vi.mock("firebase-admin/storage", () => ({ getStorage: vi.fn() }));
vi.mock("firebase-admin/functions", () => ({ getFunctions: () => mocks.functions }));
vi.mock("firebase-functions/params", () => ({ defineSecret: () => ({ value: () => "secret" }) }));
vi.mock("firebase-functions/v2/https", () => ({
  HttpsError: class HttpsError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  onCall: (...args: Array<unknown>) => args[args.length - 1],
  onRequest: (...args: Array<unknown>) => args[args.length - 1],
}));
vi.mock("firebase-functions/v2/firestore", () => ({
  onDocumentUpdated: (...args: Array<unknown>) => args[args.length - 1],
  onDocumentWritten: (...args: Array<unknown>) => args[args.length - 1],
}));
vi.mock("firebase-functions/v2/scheduler", () => ({
  onSchedule: (...args: Array<unknown>) => args[args.length - 1],
}));
vi.mock("firebase-functions/v2/tasks", () => ({
  onTaskDispatched: (...args: Array<unknown>) => args[args.length - 1],
}));
vi.mock("firebase-functions/logger", () => ({ error: vi.fn(), info: vi.fn(), warn: vi.fn() }));
vi.mock("pdfkit", () => ({ default: class PDFDocument {} }));
vi.mock("google-auth-library", () => ({
  GoogleAuth: vi.fn(() => ({ getIdTokenClient: mocks.getIdTokenClient })),
}));

import {
  createEquipment,
  pollConnectedBaanoolEquipment,
  recordLegalConsent,
  refreshBaanoolEquipmentTelemetry,
  scheduleBaanoolEquipmentPolls,
  submitOnboarding,
} from "./index";
import type { Firestore } from "firebase-admin/firestore";
import { persistBaanoolEquipmentTelemetry } from "./iot-telemetry-persistence";

describe("recordLegalConsent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists the selected signup role even when consent is already recorded", async () => {
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({
        role: undefined,
        legalConsent: {
          termsVersion: "2026-12-13-v1",
          privacyVersion: "2026-12-13-v1",
          acceptedAt: "accepted",
        },
      }),
    });

    await expect(
      (recordLegalConsent as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          terms: "2026-12-13-v1",
          privacy: "2026-12-13-v1",
          role: "operator",
        },
      }),
    ).resolves.toMatchObject({ recorded: true });

    expect(mocks.transaction.set).toHaveBeenCalledWith(
      mocks.profileRef,
      expect.objectContaining({ role: "operator" }),
      { merge: true },
    );
    expect(mocks.transaction.set).toHaveBeenCalledWith(
      mocks.workspaceRef,
      expect.objectContaining({ role: "operator" }),
      { merge: true },
    );
  });

  it("rejects changing an existing signup role", async () => {
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "asset_owner" }),
    });

    await expect(
      (recordLegalConsent as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          terms: "2026-12-13-v1",
          privacy: "2026-12-13-v1",
          role: "operator",
        },
      }),
    ).rejects.toMatchObject({ code: "permission-denied" });

    expect(mocks.transaction.set).not.toHaveBeenCalled();
  });
});

describe("submitOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ legalConsent: { termsVersion: "1", privacyVersion: "1" } }),
    });
  });

  it("allows first onboarding when signup has already created a consent-only profile", async () => {
    await expect(
      (submitOnboarding as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          role: "asset_owner",
          fullName: "Amina Okafor",
          phone: "+2348000000000",
          address: "Kano, Nigeria",
          governmentIdType: "national_id",
          governmentIdNumber: "ID-12345",
        },
      }),
    ).resolves.toEqual({ status: "pending_review" });

    expect(mocks.profileRef.set).toHaveBeenCalledWith(
      expect.objectContaining({ onboardingStatus: "pending_review" }),
      { merge: true },
    );
  });

  it("allows first onboarding when the existing profile contains only the matching role", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "asset_owner" }),
    });

    await expect(
      (submitOnboarding as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          role: "asset_owner",
          fullName: "Amina Okafor",
          phone: "+2348000000000",
          address: "Kano, Nigeria",
          governmentIdType: "national_id",
          governmentIdNumber: "ID-12345",
        },
      }),
    ).resolves.toEqual({ status: "pending_review" });
  });

  it("rejects changing the selected role for an existing role-only profile", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "asset_owner" }),
    });

    await expect(
      (submitOnboarding as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          role: "operator",
          fullName: "Amina Okafor",
          phone: "+2348000000000",
          address: "Kano, Nigeria",
          governmentIdType: "national_id",
          governmentIdNumber: "ID-12345",
        },
      }),
    ).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("still blocks changes to a submitted profile without requested corrections", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "asset_owner", verificationStatus: "pending" }),
    });

    await expect(
      (submitOnboarding as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: {
          role: "asset_owner",
          fullName: "Amina Okafor",
          phone: "+2348000000000",
          address: "Kano, Nigeria",
          governmentIdType: "national_id",
          governmentIdNumber: "ID-12345",
        },
      }),
    ).rejects.toMatchObject({ code: "failed-precondition" });
  });
});

describe("createEquipment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const equipmentInput = {
    name: "Pump one",
    type: "Irrigation pump",
    pricePerHectareNgn: 4000,
    specification: "Model X",
    location: "Kano",
    imageUrl: "https://example.com/image.jpg",
    ownershipProofUrl: "https://example.com/proof.jpg",
    iotDeviceName: "Pump one",
    iotConnected: true,
    latitude: 12.0,
    longitude: 8.5,
    iotTelemetry: {
      location: { latitude: 12.0, longitude: 8.5 },
      status: "online",
      powerState: "off",
      acc: "off",
      gsmSignal: "good",
      statusLabel: "online",
      batteryPercent: 100,
    },
  };

  it("uses the approved owner profile when the auth token has no role claims", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "asset_owner", verificationStatus: "approved" }),
    });

    await expect(
      (createEquipment as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: equipmentInput,
      }),
    ).resolves.toEqual({ equipmentId: "equipment-1" });

    expect(mocks.equipmentRef.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: "user-1",
        name: "Pump one",
        iotTelemetry: expect.objectContaining({
          status: "online",
          statusLabel: "online",
          batteryPercent: 100,
        }),
      }),
    );
  });

  it("still rejects a non-owner profile when the auth token has no role claims", async () => {
    mocks.profileRef.get.mockResolvedValue({
      exists: true,
      data: () => ({ role: "operator", verificationStatus: "approved" }),
    });

    await expect(
      (createEquipment as unknown as (request: unknown) => Promise<unknown>)({
        auth: { uid: "user-1", token: {} },
        data: equipmentInput,
      }),
    ).rejects.toMatchObject({ code: "permission-denied" });

    expect(mocks.equipmentRef.create).not.toHaveBeenCalled();
  });

  it("rejects the string null instead of saving it as an equipment name", async () => {
    await expect(
      (createEquipment as unknown as (request: unknown) => Promise<unknown>)({
        auth: {
          uid: "user-1",
          token: { role: "asset_owner", verificationStatus: "approved" },
        },
        data: { ...equipmentInput, name: "null", iotDeviceName: "null" },
      }),
    ).rejects.toMatchObject({ code: "invalid-argument" });

    expect(mocks.equipmentRef.create).not.toHaveBeenCalled();
  });
});

describe("refreshBaanoolEquipmentTelemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists the normalized status label and valid battery reading", async () => {
    mocks.equipmentRef.get.mockResolvedValue({
      exists: true,
      data: () => ({
        ownerId: "user-1",
        iotConnected: true,
        iotDeviceName: "Pump one",
      }),
    });
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({ ownerId: "user-1", iotTelemetry: { powerState: "off" } }),
    });

    await expect(
      (refreshBaanoolEquipmentTelemetry as unknown as (request: unknown) => Promise<unknown>)({
        auth: {
          uid: "user-1",
          token: { role: "asset_owner", verificationStatus: "approved" },
        },
        data: {
          equipmentId: "equipment-1",
          iotTelemetry: {
            location: { latitude: 12, longitude: 8.5 },
            status: "online",
            statusLabel: "online",
            batteryPercent: 100,
            powerState: "off",
            acc: "Turn off",
            gsmSignal: "Strong",
          },
        },
      }),
    ).resolves.toEqual({ equipmentId: "equipment-1", refreshed: true });

    expect(mocks.transaction.update).toHaveBeenCalledWith(
      mocks.equipmentRef,
      expect.objectContaining({
        iotTelemetry: expect.objectContaining({
          status: "online",
          statusLabel: "online",
          batteryPercent: 100,
        }),
      }),
    );
  });
});

describe("server telemetry polling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates one work log on power-on, closes it on power-off, and ignores repeated readings", async () => {
    let currentPowerState: "off" | "on" = "off";
    const openLog = {
      id: "work-log-1",
      ref: mocks.openLogRef,
      data: () => ({ startedAt: { toMillis: () => 1_000 } }),
    };
    mocks.transaction.get.mockImplementation(async (reference: unknown) => {
      if (reference === mocks.equipmentRef) {
        return {
          exists: true,
          data: () => ({
            ownerId: "user-1",
            iotTelemetry: { powerState: currentPowerState },
          }),
        };
      }
      if (reference === mocks.openLogsQuery) {
        return { docs: currentPowerState === "on" ? [openLog] : [] };
      }
      if (reference === mocks.activeRequestsQuery) return { docs: [] };
      throw new Error("Unexpected Firestore query.");
    });

    const makeTelemetry = (powerState: "on" | "off", observedAt: number) => ({
      nextPowerState: powerState,
      observedAt: new Date(observedAt),
      equipmentUpdates: { iotTelemetry: { powerState } },
      nowAddress: "IoT location (12.000000, 8.500000)",
      latitude: 12,
      longitude: 8.5,
    });

    await persistBaanoolEquipmentTelemetry(
      mocks.db as unknown as Firestore,
      "equipment-1",
      "user-1",
      makeTelemetry("on", 2_000),
    );
    currentPowerState = "on";

    await persistBaanoolEquipmentTelemetry(
      mocks.db as unknown as Firestore,
      "equipment-1",
      "user-1",
      makeTelemetry("on", 3_000),
    );

    expect(mocks.transaction.create).toHaveBeenCalledOnce();
    expect(mocks.transaction.create).toHaveBeenCalledWith(
      mocks.openLogRef,
      expect.objectContaining({ ownerId: "user-1", endedAt: null }),
    );

    await persistBaanoolEquipmentTelemetry(
      mocks.db as unknown as Firestore,
      "equipment-1",
      "user-1",
      makeTelemetry("off", 4_000),
    );

    expect(mocks.transaction.update).toHaveBeenCalledWith(
      mocks.openLogRef,
      expect.objectContaining({ endedAt: expect.anything(), durationSeconds: 3 }),
    );
    expect(mocks.transaction.create).toHaveBeenCalledOnce();
  });
});

describe("BAANOO poll scheduling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.scheduleState.exists = false;
    mocks.scheduleState.status = undefined;
    mocks.enqueueTask.mockResolvedValue(undefined);
  });

  it("enqueues two tasks 30 seconds apart once per scheduler minute", async () => {
    mocks.transaction.get.mockImplementation(async (reference: unknown) => {
      if (reference === mocks.scheduleMarkerRef) {
        return {
          exists: mocks.scheduleState.exists,
          data: () => ({ status: mocks.scheduleState.status }),
        };
      }
      throw new Error("Unexpected Firestore reference.");
    });

    const invoke = scheduleBaanoolEquipmentPolls as unknown as (event: {
      scheduleTime: string;
    }) => Promise<void>;
    const event = { scheduleTime: "2026-12-15T08:30:00Z" };
    await invoke(event);
    await invoke(event);

    const scheduledTimes = mocks.enqueueTask.mock.calls.map(([, options]) =>
      options.scheduleTime.toISOString(),
    );
    expect(scheduledTimes).toEqual(["2026-12-15T08:30:00.000Z", "2026-12-15T08:30:30.000Z"]);
    expect(mocks.enqueueTask).toHaveBeenCalledTimes(2);
    expect(mocks.transaction.create).toHaveBeenCalledOnce();
  });
});

describe("pollConnectedBaanoolEquipment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getIdTokenClient.mockResolvedValue({ request: mocks.idTokenRequest });
    mocks.idTokenRequest.mockResolvedValue({ status: 200, data: { results: [] } });
  });

  it("polls connected devices and persists their readings without owner authentication", async () => {
    mocks.equipmentQuery.get.mockResolvedValue({
      docs: [
        {
          id: "equipment-1",
          data: () => ({
            ownerId: "user-1",
            iotConnected: true,
            iotDeviceName: "Pump 1",
          }),
        },
        {
          id: "equipment-2",
          data: () => ({
            ownerId: "user-2",
            iotConnected: false,
            iotDeviceName: "Pump 2",
          }),
        },
        {
          id: "equipment-3",
          data: () => ({ ownerId: "user-3", iotConnected: true }),
        },
      ],
    });
    mocks.idTokenRequest.mockResolvedValue({
      status: 200,
      data: {
        requestId: "route-request-1",
        results: [
          {
            equipmentId: "equipment-1",
            telemetry: {
              location: { latitude: 12, longitude: 8.5 },
              status: "online",
              statusLabel: "online",
              batteryPercent: 100,
              powerState: "off",
              acc: "Turn off",
              gsmSignal: "Strong",
            },
          },
        ],
      },
    });
    mocks.transaction.get.mockImplementation(async (reference: unknown) => {
      if (reference === mocks.equipmentRef) {
        return {
          exists: true,
          data: () => ({ ownerId: "user-1", iotTelemetry: { powerState: "off" } }),
        };
      }
      throw new Error("Unexpected Firestore reference.");
    });

    const invoke = pollConnectedBaanoolEquipment as unknown as (request: {
      data: Record<string, unknown>;
    }) => Promise<void>;
    await invoke({ data: {} });

    expect(mocks.equipmentQuery.where).toHaveBeenCalledWith("iotConnected", "==", true);
    expect(mocks.getIdTokenClient).toHaveBeenCalledWith(
      "https://solarsharex.vercel.app/api/iot/baanool",
    );
    expect(mocks.idTokenRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://solarsharex.vercel.app/api/iot/baanool",
        method: "POST",
        headers: expect.objectContaining({ "x-baanool-poll": "1" }),
        data: {
          action: "poll",
          devices: [{ equipmentId: "equipment-1", equipmentName: "Pump 1" }],
        },
      }),
    );
    expect(mocks.transaction.update).toHaveBeenCalledWith(
      mocks.equipmentRef,
      expect.objectContaining({
        iotTelemetry: expect.objectContaining({ batteryPercent: 100, powerState: "off" }),
      }),
    );
  });

  it("logs the request and persistence stages for a successful poll batch", async () => {
    const minuteKey = "2026-12-15T15-30-00-000Z";
    mocks.equipmentQuery.get.mockResolvedValue({
      docs: [
        {
          id: "equipment-1",
          data: () => ({
            ownerId: "user-1",
            iotConnected: true,
            iotDeviceName: "Pump 1",
          }),
        },
      ],
    });
    mocks.idTokenRequest.mockResolvedValue({
      status: 200,
      data: {
        requestId: "route-request-success",
        results: [
          {
            equipmentId: "equipment-1",
            telemetry: {
              location: { latitude: 12, longitude: 8.5 },
              status: "online",
              powerState: "off",
            },
          },
        ],
      },
    });
    mocks.transaction.get.mockResolvedValue({
      exists: true,
      data: () => ({ ownerId: "user-1", iotTelemetry: { powerState: "off" } }),
    });

    const invoke = pollConnectedBaanoolEquipment as unknown as (request: {
      data: Record<string, unknown>;
    }) => Promise<void>;
    await invoke({ data: { minuteKey } });

    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll task started",
      expect.objectContaining({ minuteKey, connectedEquipmentCount: 1 }),
    );
    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll request started",
      expect.objectContaining({ minuteKey, batchNumber: 1, batchSize: 1 }),
    );
    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll response received",
      expect.objectContaining({
        minuteKey,
        batchNumber: 1,
        statusCode: 200,
        requestId: "route-request-success",
        resultCount: 1,
        durationMs: expect.any(Number),
      }),
    );
    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll batch completed",
      expect.objectContaining({
        minuteKey,
        batchNumber: 1,
        requestId: "route-request-success",
        requestedDeviceCount: 1,
        resultCount: 1,
        persistedCount: 1,
        failedCount: 0,
      }),
    );
  });

  it("logs and rethrows outbound transport failures", async () => {
    const minuteKey = "2026-12-15T15-30-30-000Z";
    const requestError = Object.assign(new Error("request failed"), { code: "ECONNRESET" });
    mocks.equipmentQuery.get.mockResolvedValue({
      docs: [
        {
          id: "equipment-1",
          data: () => ({
            ownerId: "user-1",
            iotConnected: true,
            iotDeviceName: "Pump 1",
          }),
        },
      ],
    });
    mocks.idTokenRequest.mockRejectedValue(requestError);

    const invoke = pollConnectedBaanoolEquipment as unknown as (request: {
      data: Record<string, unknown>;
    }) => Promise<void>;
    await expect(invoke({ data: { minuteKey } })).rejects.toBe(requestError);

    expect(logError).toHaveBeenCalledWith(
      "BAANOO poll endpoint request failed",
      expect.objectContaining({
        minuteKey,
        batchNumber: 1,
        batchSize: 1,
        errorCode: "ECONNRESET",
        durationMs: expect.any(Number),
      }),
    );
  });

  it("logs the BAANOO device name and retry reason for Firebase poll failures", async () => {
    mocks.equipmentQuery.get.mockResolvedValue({
      docs: [
        {
          id: "equipment-1",
          data: () => ({
            ownerId: "user-1",
            iotConnected: true,
            iotDeviceName: "00001NA - 1.2HP",
          }),
        },
      ],
    });
    mocks.idTokenRequest.mockResolvedValue({
      status: 200,
      data: {
        requestId: "route-request-timeout",
        results: [
          {
            equipmentId: "equipment-1",
            errorCode: "transient_portal_error",
            failureReason: "playwright_timeout",
            failureStage: "device_selection",
            routeDiagnosticsVersion: "device-name-candidates-v2",
            deviceNameCandidateCount: 2,
            deviceNameCandidates: ["00001NA", "00001NA - 1.2HP"],
            retryable: true,
          },
        ],
      },
    });

    const invoke = pollConnectedBaanoolEquipment as unknown as (request: {
      data: Record<string, unknown>;
    }) => Promise<void>;
    await expect(invoke({ data: {} })).rejects.toThrow(
      "BAANOO poll task contains retryable device failures.",
    );

    expect(logError).toHaveBeenCalledWith(
      "BAANOO device poll failed",
      expect.objectContaining({
        requestId: "route-request-timeout",
        equipmentId: "equipment-1",
        iotDeviceName: "00001NA - 1.2HP",
        errorCode: "transient_portal_error",
        failureReason: "playwright_timeout",
        failureStage: "device_selection",
        routeDiagnosticsVersion: "device-name-candidates-v2",
        deviceNameCandidateCount: 2,
        deviceNameCandidates: ["00001NA", "00001NA - 1.2HP"],
      }),
    );
    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll batch completed",
      expect.objectContaining({
        requestId: "route-request-timeout",
        requestedDeviceCount: 1,
        resultCount: 1,
        persistedCount: 0,
        failedCount: 1,
      }),
    );
  });

  it("does not call BAANOO when no connected equipment is found", async () => {
    const minuteKey = "2026-12-15T15-30-00-000Z";
    mocks.equipmentQuery.get.mockResolvedValue({ docs: [] });
    const invoke = pollConnectedBaanoolEquipment as unknown as (request: {
      data: Record<string, unknown>;
    }) => Promise<void>;

    await invoke({ data: { minuteKey } });

    expect(mocks.getIdTokenClient).not.toHaveBeenCalled();
    expect(mocks.idTokenRequest).not.toHaveBeenCalled();
    expect(logInfo).toHaveBeenCalledWith(
      "BAANOO poll task started",
      expect.objectContaining({ minuteKey, connectedEquipmentCount: 0 }),
    );
    expect(logInfo).toHaveBeenCalledWith(
      "No connected BAANOO equipment to poll",
      expect.objectContaining({ minuteKey, connectedEquipmentCount: 0 }),
    );
  });
});
