import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const profileRef = { get: vi.fn(), set: vi.fn() };
  const preferencesRef = { set: vi.fn() };
  const workspaceRef = { set: vi.fn() };
  const equipmentRef = { id: "equipment-1", create: vi.fn(), get: vi.fn() };
  const transaction = {
    get: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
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
          : path.startsWith("equipment/")
            ? equipmentRef
            : preferencesRef,
    ),
    collection: vi.fn(() => ({ doc: vi.fn(() => equipmentRef) })),
    runTransaction: vi.fn((callback: (transaction: typeof mocks.transaction) => unknown) =>
      callback(transaction),
    ),
  };
  return { profileRef, preferencesRef, workspaceRef, equipmentRef, transaction, auth, db };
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
vi.mock("firebase-functions/logger", () => ({ error: vi.fn(), info: vi.fn(), warn: vi.fn() }));
vi.mock("pdfkit", () => ({ default: class PDFDocument {} }));

import {
  createEquipment,
  recordLegalConsent,
  refreshBaanoolEquipmentTelemetry,
  submitOnboarding,
} from "./index";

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
