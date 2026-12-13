import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const profileRef = { get: vi.fn(), set: vi.fn() };
  const preferencesRef = { set: vi.fn() };
  const auth = {
    getUser: vi.fn().mockResolvedValue({ customClaims: {} }),
    setCustomUserClaims: vi.fn().mockResolvedValue(undefined),
  };
  const db = {
    doc: vi.fn((path: string) => (path === "users/user-1" ? profileRef : preferencesRef)),
  };
  return { profileRef, preferencesRef, auth, db };
});

vi.mock("firebase-admin/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => mocks.auth }));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: vi.fn() },
  FieldValue: {
    delete: () => "delete-field",
    serverTimestamp: () => "server-time",
  },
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

import { submitOnboarding } from "./index";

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
