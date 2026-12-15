import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFunctions } from "firebase-admin/functions";
import { FieldPath, FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { getStorage } from "firebase-admin/storage";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onDocumentUpdated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule, type ScheduledEvent } from "firebase-functions/v2/scheduler";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import { GoogleAuth } from "google-auth-library";
import * as logger from "firebase-functions/logger";
import PDFDocument from "pdfkit";
import {
  buildEquipmentTelemetryNotification,
  getChangedTelemetryFields,
  getTelemetryNotificationDocumentId,
} from "./iot-telemetry";
import {
  persistBaanoolEquipmentTelemetry,
  type BaanoolTelemetryUpdate,
} from "./iot-telemetry-persistence";
import { validateEquipmentRateNgn } from "./finance/calculations";
import {
  EquipmentPriceUpdateError,
  validateEquipmentPriceUpdate,
} from "./finance/equipment-pricing";
import {
  calculateEquipmentPriceQuote,
  getEligibleEquipmentIdsForOwner,
  isWithinBroadcastRadius,
  matchesPriceQuoteCandidates,
  matchesStoredPriceQuote,
  type EquipmentQuoteInput,
  type PriceQuoteInput,
  type StoredPriceQuote,
} from "./finance/quotes";
import {
  buildInvoiceRecord,
  canAdvanceServiceRequestProgress,
  canCompleteServiceRequest,
  createAssignmentPriceSnapshot,
  getVerificationAuditData,
  isValidLocalScheduleDate,
  matchesCurrentScheduleProposal,
} from "./finance/job-lifecycle";
import {
  PaystackApiError,
  PaystackClient,
  verifyPaystackWebhookSignature,
} from "./finance/paystack";
import {
  assertVerifiedTransactionMatchesInvoice,
  canApplyVerifiedPayment,
  createPaymentReference,
  getPaymentIdFromVerifiedTransaction,
  PaymentVerificationError,
  validatePaymentSettlement,
} from "./finance/payments";
import {
  applyPayoutOutcome,
  createWithdrawalReference,
  readWalletBalanceInKobo,
  reservePayoutBalance,
} from "./finance/transfers";
import {
  buildLegalConsentRecord,
  isCurrentLegalPolicyVersion,
  LEGAL_POLICY_VERSIONS,
} from "./legal-consent";
import {
  ADMIN_COLLECTIONS,
  decodeAdminCursor,
  encodeAdminCursor,
  isAdminCursorPath,
  parseAdminListInput,
} from "./admin-queries";
import { buildPublicOperatorProfile } from "./operator-directory";

initializeApp();
const db = getFirestore();
const storage = getStorage();
const PAYSTACK_SECRET_KEY = defineSecret("PAYSTACK_SECRET_KEY");
const BAANOO_POLL_URL = "https://solarsharex.vercel.app/api/iot/baanool";
const BAANOO_POLL_BATCH_SIZE = 5;
const baanoolPollAuth = new GoogleAuth();
const BAANOO_TEST_EQUIPMENT_ID = "baanool-iot-test-pump-1";
const BAANOO_TEST_OWNER_UID = "VXuZsSXH8dVoTzlspgeczl4uLMF3";
const SERVICES = ["irrigation", "threshing", "milling", "haulage"] as const;
type Service = (typeof SERVICES)[number];
type Role =
  "farmer" | "booking_agent" | "asset_owner" | "operator" | "operations" | "admin" | "superadmin";
type AuthContext = { uid: string; token: Record<string, unknown> };
export const recordLegalConsent = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const data = request.data as Record<string, unknown> | undefined;
  if (!isCurrentLegalPolicyVersion(data?.terms, data?.privacy)) {
    throw new HttpsError(
      "failed-precondition",
      "The Terms and Privacy Policy changed. Review them and accept the current versions.",
    );
  }
  const requestedRole = data?.role;
  if (
    requestedRole !== undefined &&
    requestedRole !== "asset_owner" &&
    requestedRole !== "operator" &&
    requestedRole !== "booking_agent"
  ) {
    throw new HttpsError("invalid-argument", "Choose a supported signup role.");
  }

  const profileRef = db.doc(`users/${auth.uid}`);
  await db.runTransaction(async (transaction) => {
    const profile = await transaction.get(profileRef);
    const profileData = profile.data();
    const existingRole = profileData?.role;
    if (requestedRole && existingRole && existingRole !== requestedRole) {
      throw new HttpsError("permission-denied", "Your account role cannot be changed here.");
    }

    const existing = profileData?.legalConsent as
      { termsVersion?: unknown; privacyVersion?: unknown; acceptedAt?: unknown } | undefined;
    const hasCurrentConsent =
      existing?.termsVersion === LEGAL_POLICY_VERSIONS.terms &&
      existing?.privacyVersion === LEGAL_POLICY_VERSIONS.privacy &&
      Boolean(existing.acceptedAt);
    if (hasCurrentConsent && !requestedRole) return;

    const updatedAt = FieldValue.serverTimestamp();
    transaction.set(
      profileRef,
      {
        ...(requestedRole ? { role: requestedRole } : {}),
        ...(!hasCurrentConsent ? { legalConsent: buildLegalConsentRecord(updatedAt) } : {}),
        updatedAt,
      },
      { merge: true },
    );
    if (requestedRole) {
      transaction.set(
        db.doc(`users/${auth.uid}/preferences/workspace`),
        { role: requestedRole, updatedAt },
        { merge: true },
      );
    }
  });
  return {
    termsVersion: LEGAL_POLICY_VERSIONS.terms,
    privacyVersion: LEGAL_POLICY_VERSIONS.privacy,
    recorded: true,
  };
});

const roleOf = (auth: AuthContext | null | undefined): Role | undefined => {
  const role = auth?.token.role;
  if (role === "superadmin") return "admin";
  return typeof role === "string" ? (role as Role) : undefined;
};
function requireAuth(auth: AuthContext | null | undefined) {
  if (!auth) throw new HttpsError("unauthenticated", "Sign in is required.");
  return auth;
}
function requireRole(auth: Parameters<typeof roleOf>[0], roles: Role[]) {
  const role = roleOf(requireAuth(auth));
  if (!role || !roles.includes(role))
    throw new HttpsError("permission-denied", "This account cannot perform this action.");
  if (
    ["asset_owner", "operator", "booking_agent"].includes(role) &&
    auth?.token.verificationStatus !== "approved"
  )
    throw new HttpsError(
      "failed-precondition",
      "Your account must be approved before using this workspace action.",
    );
  return role;
}
async function requireRoleWithProfileFallback(auth: Parameters<typeof roleOf>[0], roles: Role[]) {
  const authenticated = requireAuth(auth);
  if (
    authenticated.token.role !== undefined &&
    authenticated.token.verificationStatus !== undefined
  )
    return requireRole(authenticated, roles);

  const profile = await db.doc(`users/${authenticated.uid}`).get();
  const profileData = profile.data();
  const role = authenticated.token.role ?? profileData?.role;
  const verificationStatus =
    authenticated.token.verificationStatus ?? profileData?.verificationStatus;
  const effectiveAuth = {
    ...authenticated,
    token: {
      ...authenticated.token,
      role,
      verificationStatus,
    },
  };
  const authorizedRole = requireRole(effectiveAuth, roles);

  const firebaseUser = await getAuth().getUser(authenticated.uid);
  await getAuth().setCustomUserClaims(authenticated.uid, {
    ...firebaseUser.customClaims,
    role,
    verificationStatus,
  });
  return authorizedRole;
}
function text(v: unknown, field: string, max: number, optional = false): string | undefined {
  if (optional && (v == null || (typeof v === "string" && !v.trim()))) return;
  if (typeof v !== "string" || !v.trim() || v.trim().length > max)
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  return v.trim();
}
function baanoolStatusFields(telemetry: Record<string, unknown>) {
  const status =
    telemetry.status === "online" || telemetry.status === "offline" ? telemetry.status : "unknown";
  const reportedLabel = text(telemetry.statusLabel, "IoT status label", 80, true);
  const statusLabel =
    status === "online"
      ? "online"
      : status === "offline"
        ? reportedLabel && /^offline\b/i.test(reportedLabel)
          ? reportedLabel
          : "offline"
        : "unknown";
  const batteryPercent =
    typeof telemetry.batteryPercent === "number" &&
    Number.isFinite(telemetry.batteryPercent) &&
    telemetry.batteryPercent >= 0 &&
    telemetry.batteryPercent <= 100
      ? telemetry.batteryPercent
      : undefined;

  return {
    status,
    statusLabel,
    ...(batteryPercent !== undefined ? { batteryPercent } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function buildBaanoolTelemetryUpdate(rawTelemetry: unknown): BaanoolTelemetryUpdate {
  if (!isRecord(rawTelemetry)) {
    throw new HttpsError("invalid-argument", "IoT telemetry is missing.");
  }
  const telemetry = rawTelemetry;
  const location = isRecord(telemetry.location) ? telemetry.location : undefined;
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new HttpsError("invalid-argument", "IoT coordinates are invalid.");
  }

  const nextPowerState =
    telemetry.powerState === "on" || telemetry.powerState === "off"
      ? telemetry.powerState
      : "unknown";
  const observedAt = new Date();
  const nowAddress =
    typeof telemetry.locationAddress === "string" && telemetry.locationAddress.trim()
      ? `${telemetry.locationAddress.trim()} (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`
      : `IoT location (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`;
  const equipmentUpdates = {
    latitude,
    longitude,
    location: nowAddress,
    iotTelemetry: {
      location: { latitude, longitude },
      ...baanoolStatusFields(telemetry),
      powerState: nextPowerState,
      acc: text(telemetry.acc, "ACC state", 80, true) ?? null,
      gsmSignal: text(telemetry.gsmSignal, "GSM signal", 40, true) ?? null,
      reportedAt: typeof telemetry.reportedAt === "string" ? telemetry.reportedAt : null,
      observedAt: observedAt.toISOString(),
      source: "BAANOO IoT portal",
    },
    updatedAt: FieldValue.serverTimestamp(),
  };

  return { nextPowerState, observedAt, equipmentUpdates, nowAddress, latitude, longitude };
}

function serviceInput(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new HttpsError("invalid-argument", "Request body is invalid.");
  const x = raw as Record<string, unknown>;
  if (!SERVICES.includes(x.serviceType as Service))
    throw new HttpsError("invalid-argument", "Invalid service type.");
  const date = text(x.requestedDate, "requested date", 10)!;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new HttpsError("invalid-argument", "Invalid requested date.");
  const availabilityNotes = text(x.availabilityNotes, "availability notes", 1000, true);
  const notes = text(x.notes, "notes", 2000, true);
  const latitude = x.latitude == null || x.latitude === "" ? null : Number(x.latitude);
  const longitude = x.longitude == null || x.longitude === "" ? null : Number(x.longitude);
  const hectares = x.hectares == null || x.hectares === "" ? undefined : Number(x.hectares);
  if (
    (latitude === null) !== (longitude === null) ||
    (latitude !== null &&
      (!Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude === null ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180))
  )
    throw new HttpsError("invalid-argument", "Invalid work location coordinates.");
  if (hectares !== undefined) {
    try {
      calculateEquipmentPriceQuote(
        { serviceType: x.serviceType as Service, hectares, latitude: 0, longitude: 0 },
        [],
      );
    } catch (error) {
      throw new HttpsError(
        "invalid-argument",
        error instanceof Error ? error.message : "Invalid farm size.",
      );
    }
  }
  return {
    serviceType: x.serviceType as Service,
    farmOrPlot: text(x.farmOrPlot, "farm or plot", 160)!,
    location: text(x.location, "location", 300)!,
    requestedDate: date,
    ...(hectares !== undefined ? { hectares } : {}),
    ...(latitude !== null && longitude !== null ? { latitude, longitude } : {}),
    ...(availabilityNotes ? { availabilityNotes } : {}),
    ...(notes ? { notes } : {}),
  };
}
function parsePriceQuoteInput(raw: unknown): PriceQuoteInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new HttpsError("invalid-argument", "Quote details are invalid.");
  const data = raw as Record<string, unknown>;
  const input = {
    serviceType: typeof data.serviceType === "string" ? data.serviceType : "",
    hectares: Number(data.hectares),
    latitude: data.latitude == null || data.latitude === "" ? Number.NaN : Number(data.latitude),
    longitude:
      data.longitude == null || data.longitude === "" ? Number.NaN : Number(data.longitude),
  };
  try {
    calculateEquipmentPriceQuote(input, []);
  } catch (error) {
    throw new HttpsError(
      "invalid-argument",
      error instanceof Error ? error.message : "Quote details are invalid.",
    );
  }
  return input;
}
async function getCurrentEquipmentPriceQuote(input: PriceQuoteInput) {
  const equipment = await db.collection("equipment").get();
  const ownerIds = [
    ...new Set(
      equipment.docs
        .map((item) => item.data().ownerId)
        .filter((ownerId): ownerId is string => typeof ownerId === "string"),
    ),
  ];
  const ownerPreferences = await Promise.all(
    ownerIds.map((ownerId) => db.doc(`users/${ownerId}/preferences/workspace`).get()),
  );
  const unavailableOwnerIds = new Set(
    ownerPreferences.flatMap((preferences, index) =>
      preferences.data()?.available === false ? [ownerIds[index]] : [],
    ),
  );
  const rows: EquipmentQuoteInput[] = equipment.docs.map((item) => {
    const data = item.data();
    const ownerId = typeof data.ownerId === "string" ? data.ownerId : undefined;
    return {
      id: item.id,
      ownerId,
      ownerAvailable: !ownerId || !unavailableOwnerIds.has(ownerId),
      type: typeof data.type === "string" ? data.type : undefined,
      availabilityStatus:
        typeof data.availabilityStatus === "string" ? data.availabilityStatus : undefined,
      status: typeof data.status === "string" ? data.status : undefined,
      iotConnected: data.iotConnected === true,
      latitude: data.latitude,
      longitude: data.longitude,
      pricePerHectareNgn: data.pricePerHectareNgn,
    };
  });
  return calculateEquipmentPriceQuote(input, rows);
}
async function assertCurrentPriceQuote(quoteId: string, agentId: string, input: PriceQuoteInput) {
  const quoteRef = db.doc(`priceQuotes/${quoteId}`);
  const quoteSnapshot = await quoteRef.get();
  const stored = quoteSnapshot.data() as StoredPriceQuote | undefined;
  if (!stored || !matchesStoredPriceQuote(stored, agentId, input, Date.now())) {
    throw new HttpsError(
      "failed-precondition",
      "This price estimate has expired or no longer matches the request. Get a new price estimate.",
    );
  }
  const current = await getCurrentEquipmentPriceQuote(input);
  if (!matchesPriceQuoteCandidates(stored.candidates, current.candidates)) {
    throw new HttpsError(
      "failed-precondition",
      "Equipment availability or prices have changed. Get a new price estimate.",
    );
  }
  return {
    quoteId,
    minimumTotalKobo: current.minimumTotalKobo,
    maximumTotalKobo: current.maximumTotalKobo,
    equipmentCount: current.equipmentCount,
    expiresAtMs: stored.expiresAtMs,
  };
}
async function audit(
  tx: FirebaseFirestore.Transaction,
  ref: FirebaseFirestore.DocumentReference,
  actorId: string,
  action: string,
  extra: Record<string, unknown> = {},
) {
  tx.create(ref.collection("auditEvents").doc(), {
    actorId,
    action,
    ...extra,
    at: FieldValue.serverTimestamp(),
  });
}

async function deliverUserNotification(input: {
  userIds: Array<string | null | undefined>;
  title: string;
  body: string;
  type: string;
  data?: Record<string, string>;
  requestId?: string;
  invitationId?: string;
  idempotencyKey?: string;
}) {
  const recipientIds = [...new Set(input.userIds.filter((id): id is string => Boolean(id)))];
  const tokens: Array<{ value: string; ref: FirebaseFirestore.DocumentReference }> = [];

  for (const userId of recipientIds) {
    const [profile, preference, tokenDocs] = await Promise.all([
      db.doc(`users/${userId}`).get(),
      db.doc(`users/${userId}/preferences/workspace`).get(),
      db.collection(`users/${userId}/notificationTokens`).get(),
    ]);
    if (!profile.exists) continue;
    if (preference.exists && preference.data()?.notifications === false) continue;

    const notification = {
      userId,
      type: input.type,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      ...(input.invitationId ? { invitationId: input.invitationId } : {}),
      title: input.title,
      body: input.body,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    };
    if (input.idempotencyKey) {
      const notificationRef = db
        .collection("notifications")
        .doc(getTelemetryNotificationDocumentId(input.idempotencyKey, userId));
      const created = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(notificationRef);
        if (existing.exists) return false;
        transaction.create(notificationRef, notification);
        return true;
      });
      if (!created) continue;
    } else {
      await db.collection("notifications").add(notification);
    }

    tokenDocs.docs.forEach((tokenDoc) => {
      const token = tokenDoc.data().token;
      if (typeof token === "string" && token.length >= 20)
        tokens.push({ value: token, ref: tokenDoc.ref });
    });
  }

  const unique = [...new Map(tokens.map((item) => [item.value, item])).values()].slice(0, 500);
  if (!unique.length) return;
  const result = await getMessaging().sendEachForMulticast({
    tokens: unique.map((item) => item.value),
    notification: { title: input.title, body: input.body },
    data: {
      type: input.type,
      ...(input.requestId ? { requestId: input.requestId } : {}),
      ...(input.invitationId ? { invitationId: input.invitationId } : {}),
      ...input.data,
    },
  });
  await Promise.all(
    result.responses.map((response, index) => {
      const code = response.error?.code ?? "";
      return !response.success &&
        (code.includes("registration-token-not-registered") ||
          code.includes("invalid-registration-token"))
        ? unique[index].ref.delete()
        : Promise.resolve();
    }),
  );
}

export const getServicePriceQuote = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const input = parsePriceQuoteInput(request.data);
  const calculation = await getCurrentEquipmentPriceQuote(input);
  if (!calculation.equipmentCount) {
    throw new HttpsError(
      "failed-precondition",
      "No available equipment for this service was found within 50 km of the farm.",
    );
  }
  const quoteRef = db.collection("priceQuotes").doc();
  const expiresAtMs = Date.now() + 5 * 60 * 1000;
  const stored: StoredPriceQuote = {
    agentId: auth.uid,
    input,
    expiresAtMs,
    candidates: calculation.candidates,
  };
  await quoteRef.create({
    ...stored,
    createdAt: FieldValue.serverTimestamp(),
  });
  return {
    quoteId: quoteRef.id,
    ...input,
    equipmentCount: calculation.equipmentCount,
    minimumTotalKobo: calculation.minimumTotalKobo,
    maximumTotalKobo: calculation.maximumTotalKobo,
    expiresAtMs,
  };
});

export const getNearbyOperators = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const equipmentId = text(
    (request.data as Record<string, unknown>)?.equipmentId,
    "equipment ID",
    128,
  )!;
  const equipment = await db.doc(`equipment/${equipmentId}`).get();
  if (!equipment.exists || equipment.data()?.ownerId !== auth.uid)
    throw new HttpsError("permission-denied", "This equipment is not owned by your account.");
  const equipmentLatitude = Number(equipment.data()?.latitude);
  const equipmentLongitude = Number(equipment.data()?.longitude);
  if (
    !Number.isFinite(equipmentLatitude) ||
    equipmentLatitude < -90 ||
    equipmentLatitude > 90 ||
    !Number.isFinite(equipmentLongitude) ||
    equipmentLongitude < -180 ||
    equipmentLongitude > 180
  )
    throw new HttpsError(
      "failed-precondition",
      "Add a valid equipment location before searching for operators.",
    );
  const operators = await db
    .collection("users")
    .where("role", "==", "operator")
    .where("verificationStatus", "==", "approved")
    .get();
  const eligible = await Promise.all(
    operators.docs.map(async (operator) => {
      const data = operator.data();
      if (data.latitude == null || data.longitude == null) return null;
      const latitude = Number(data.latitude);
      const longitude = Number(data.longitude);
      if (
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180 ||
        !isWithinBroadcastRadius(
          { latitude: equipmentLatitude, longitude: equipmentLongitude },
          { latitude, longitude },
        )
      )
        return null;
      const preferences = await db.doc(`users/${operator.id}/preferences/workspace`).get();
      if (preferences.data()?.available === false) return null;
      return buildPublicOperatorProfile(operator.id, data);
    }),
  );
  return eligible.filter((item): item is NonNullable<typeof item> => item !== null);
});

export const getOperatorPublicProfile = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const operatorId = text(
    (request.data as Record<string, unknown>)?.operatorId,
    "operator ID",
    128,
  )!;
  const [profile, equipment] = await Promise.all([
    db.doc(`users/${operatorId}`).get(),
    db
      .collection("equipment")
      .where("ownerId", "==", auth.uid)
      .where("operatorId", "==", operatorId)
      .limit(1)
      .get(),
  ]);
  if (!profile.exists || profile.data()?.role !== "operator")
    throw new HttpsError("not-found", "Operator profile was not found.");
  if (equipment.empty)
    throw new HttpsError(
      "permission-denied",
      "You can only view profiles for operators connected to your equipment.",
    );
  return buildPublicOperatorProfile(operatorId, profile.data()!);
});

export const saveWorkspaceSettings = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const actorRole = requireRole(auth, ["asset_owner", "operator", "booking_agent"]);
  const data = request.data as Record<string, unknown>;
  if (typeof data.notifications !== "boolean")
    throw new HttpsError("invalid-argument", "Choose whether to receive notifications.");
  if (actorRole !== "booking_agent" && typeof data.available !== "boolean")
    throw new HttpsError("invalid-argument", "Choose whether you are available for new work.");
  const preferences: Record<string, unknown> = {
    role: actorRole,
    notifications: data.notifications,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (actorRole !== "booking_agent") preferences.available = data.available;
  await db.doc(`users/${auth.uid}/preferences/workspace`).set(preferences, { merge: true });
  return { saved: true };
});

export const createServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const role = requireRole(auth, ["farmer", "booking_agent"]);
  const data = serviceInput(request.data);
  const raw = request.data as Record<string, unknown>;
  const farmerId =
    role === "booking_agent" ? text(raw.farmerId, "farmer ID", 128, true) : undefined;
  if (farmerId) {
    const farmer = await db.doc(`farmers/${farmerId}`).get();
    if (!farmer.exists || farmer.data()?.bookingAgentId !== auth.uid)
      throw new HttpsError("permission-denied", "This farmer is not managed by your desk.");
  }
  const status = raw.dispatchMode === "draft" ? "draft" : "broadcast";
  const priceQuoteId = text(raw.priceQuoteId, "price quote ID", 128, true);
  let quoteDetails: Awaited<ReturnType<typeof assertCurrentPriceQuote>> | undefined;
  if (status === "broadcast" || priceQuoteId) {
    if (
      !priceQuoteId ||
      data.hectares === undefined ||
      data.latitude === undefined ||
      data.longitude === undefined
    ) {
      throw new HttpsError(
        "failed-precondition",
        "Get a current price estimate and confirm the farm size and location before broadcasting.",
      );
    }
    quoteDetails = await assertCurrentPriceQuote(
      priceQuoteId,
      auth.uid,
      parsePriceQuoteInput(data),
    );
  }
  const ref = db.collection("serviceRequests").doc();
  await db.runTransaction(async (tx) => {
    tx.create(ref, {
      ...data,
      ...(quoteDetails
        ? {
            priceQuoteId: quoteDetails.quoteId,
            quoteMinimumTotalKobo: quoteDetails.minimumTotalKobo,
            quoteMaximumTotalKobo: quoteDetails.maximumTotalKobo,
            quoteEquipmentCount: quoteDetails.equipmentCount,
            quoteExpiresAtMs: quoteDetails.expiresAtMs,
          }
        : {}),
      farmerId: farmerId ?? null,
      requesterId: auth.uid,
      requesterRole: role,
      status,
      claimVersion: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 2,
    });
    await audit(tx, ref, auth.uid, status === "draft" ? "request.saved" : "request.broadcast");
  });
  return { requestId: ref.id, status, createdAt: new Date().toISOString() };
});

export const broadcastServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const requestData = request.data as Record<string, unknown>;
  const requestId = text(requestData?.requestId, "request ID", 128)!;
  const ref = db.collection("serviceRequests").doc(requestId);
  const current = await ref.get();
  if (!current.exists || current.data()?.requesterId !== auth.uid)
    throw new HttpsError("permission-denied", "This request is not owned by your desk.");
  const currentData = current.data()!;
  const priceQuoteId =
    text(requestData.priceQuoteId, "price quote ID", 128, true) ??
    text(currentData.priceQuoteId, "price quote ID", 128, true);
  if (
    !priceQuoteId ||
    currentData.hectares === undefined ||
    currentData.latitude === undefined ||
    currentData.longitude === undefined
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Get a current price estimate before broadcasting this request.",
    );
  }
  const quoteDetails = await assertCurrentPriceQuote(
    priceQuoteId,
    auth.uid,
    parsePriceQuoteInput(currentData),
  );
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.requesterId !== auth.uid)
      throw new HttpsError("permission-denied", "This request is not owned by your desk.");
    if (!["draft", "cancelled"].includes(String(snap.data()?.status)))
      throw new HttpsError("failed-precondition", "This request cannot be broadcast.");
    tx.update(ref, {
      status: "broadcast",
      priceQuoteId: quoteDetails.quoteId,
      quoteMinimumTotalKobo: quoteDetails.minimumTotalKobo,
      quoteMaximumTotalKobo: quoteDetails.maximumTotalKobo,
      quoteEquipmentCount: quoteDetails.equipmentCount,
      quoteExpiresAtMs: quoteDetails.expiresAtMs,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.broadcast");
  });
  return { requestId, status: "broadcast" };
});

export const cancelServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent", "asset_owner", "operations", "admin"]);
  const requestId = text((request.data as Record<string, unknown>)?.requestId, "request ID", 128)!;
  const ref = db.collection("serviceRequests").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    if (roleOf(auth) === "booking_agent" && current.requesterId !== auth.uid)
      throw new HttpsError("permission-denied", "This request is not owned by your desk.");
    if (roleOf(auth) === "asset_owner" && current.claimedByOwnerId !== auth.uid)
      throw new HttpsError("permission-denied", "Only the claiming owner can cancel this request.");
    if (["completed", "verified", "paid"].includes(String(current.status)))
      throw new HttpsError("failed-precondition", "Completed work cannot be cancelled.");
    tx.update(ref, {
      status: "cancelled",
      cancelledBy: auth.uid,
      cancelledAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.cancelled");
    recipients = [current.requesterId, current.claimedByOwnerId, current.assignedOperatorId];
  });
  await deliverUserNotification({
    userIds: recipients,
    title: "Service request cancelled",
    body: "The service request has been cancelled.",
    type: "service_request_cancelled",
    requestId,
  });
  return { requestId, status: "cancelled" };
});
export const confirmServiceRequestSchedule = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const actorRole = requireRole(auth, ["booking_agent", "asset_owner", "operations", "admin"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const confirmedDate = text(data.confirmedDate, "confirmed date", 64)!;
  if (!isValidLocalScheduleDate(confirmedDate))
    throw new HttpsError("invalid-argument", "Choose a valid proposed date and time.");
  const ref = db.collection("serviceRequests").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    if (current.status === "operator_assigned" && actorRole !== "booking_agent")
      throw new HttpsError(
        "permission-denied",
        "The booking agent must confirm the proposed schedule before work begins.",
      );
    if (roleOf(auth) === "booking_agent" && current.requesterId !== auth.uid)
      throw new HttpsError("permission-denied", "This request is not owned by your desk.");
    if (roleOf(auth) === "asset_owner" && current.claimedByOwnerId !== auth.uid)
      throw new HttpsError(
        "permission-denied",
        "Only the claiming owner can confirm this schedule.",
      );
    if (
      !["operator_assigned", "operator_change_requested", "customer_time_confirmation"].includes(
        String(current.status),
      )
    )
      throw new HttpsError("failed-precondition", "Request is not awaiting schedule confirmation.");
    if (!matchesCurrentScheduleProposal(current.proposedDate, confirmedDate))
      throw new HttpsError(
        "failed-precondition",
        "Confirm the exact date and time proposed by the operator.",
      );
    tx.update(ref, {
      status: "confirmed",
      confirmedDate,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.schedule_confirmed", { confirmedDate });
    recipients = [current.requesterId, current.claimedByOwnerId, current.assignedOperatorId];
  });
  await deliverUserNotification({
    userIds: recipients,
    title: "Service schedule confirmed",
    body: `The service is confirmed for ${confirmedDate}.`,
    type: "service_request_schedule_confirmed",
    requestId,
  });
  return { requestId, status: "confirmed" };
});

export const sendRequestMessage = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent", "asset_owner", "operator", "operations", "admin"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const body = text(data.body, "message", 4000)!;
  const requestRef = db.collection("serviceRequests").doc(requestId);
  const requestSnap = await requestRef.get();
  if (!requestSnap.exists) throw new HttpsError("not-found", "Request was not found.");
  const current = requestSnap.data()!;
  const participants = [
    current.requesterId,
    current.claimedByOwnerId,
    current.assignedOperatorId,
  ].filter((id): id is string => typeof id === "string");
  if (!participants.includes(auth.uid) && !["operations", "admin"].includes(String(roleOf(auth))))
    throw new HttpsError("permission-denied", "You are not a participant in this request.");
  const messageRef = requestRef.collection("messages").doc();
  await messageRef.create({
    messageId: messageRef.id,
    requestId,
    senderId: auth.uid,
    body,
    createdAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  });
  await deliverUserNotification({
    userIds: participants.filter((id) => id !== auth.uid),
    title: "New service message",
    body: body.length > 120 ? `${body.slice(0, 117)}...` : body,
    type: "service_request_message",
    requestId,
  });
  return { requestId, messageId: messageRef.id };
});

export const sendPlatformMessage = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["admin", "operations"]);
  const data = request.data as Record<string, unknown>;
  const scope = text(data.scope, "recipient scope", 16)!;
  const title = text(data.title, "message title", 120)!;
  const body = text(data.body, "message body", 4000)!;
  let recipients: FirebaseFirestore.DocumentSnapshot[];

  if (scope === "user") {
    const userId = text(data.userId, "recipient", 128)!;
    const recipient = await db.doc(`users/${userId}`).get();
    if (!recipient.exists) throw new HttpsError("not-found", "Recipient was not found.");
    recipients = [recipient];
  } else if (scope === "role") {
    const targetRole = text(data.role, "recipient role", 32)!;
    if (
      !(
        ["farmer", "booking_agent", "asset_owner", "operator", "operations", "admin"] as string[]
      ).includes(targetRole)
    )
      throw new HttpsError("invalid-argument", "Recipient role is invalid.");
    recipients = (await db.collection("users").where("role", "==", targetRole).get()).docs;
  } else if (scope === "all") {
    recipients = (await db.collection("users").get()).docs;
  } else {
    throw new HttpsError("invalid-argument", "Choose a user, role, or all users.");
  }

  if (!recipients.length) throw new HttpsError("not-found", "No users match this audience.");
  if (recipients.length > 5000)
    throw new HttpsError("resource-exhausted", "This audience is too large to message at once.");

  await deliverUserNotification({
    userIds: recipients.map((recipient) => recipient.id),
    title,
    body,
    type: "admin_message",
  });

  for (let start = 0; start < recipients.length; start += 450) {
    const batch = db.batch();
    for (const recipient of recipients.slice(start, start + 450)) {
      const notification = db.collection("notifications").doc();
      batch.create(notification, {
        userId: recipient.id,
        recipientId: recipient.id,
        senderId: auth.uid,
        title,
        body,
        type: "admin_message",
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
      });
    }
    await batch.commit();
  }

  return { sentCount: recipients.length, scope };
});

export const broadcastOrder = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const data = request.data as Record<string, unknown>;
  const orderId = text(data?.orderId, "order ID", 128)!;
  const ref = db.collection("orders").doc(orderId);
  const initialOrder = await ref.get();
  if (!initialOrder.exists || initialOrder.data()?.bookingAgentId !== auth.uid)
    throw new HttpsError("permission-denied", "This order is not owned by your desk.");
  const order = initialOrder.data()!;
  if (order.status !== "ready_to_broadcast")
    throw new HttpsError("failed-precondition", "Order is not ready to broadcast.");
  const ids = Array.isArray(order.requestIds)
    ? order.requestIds.filter((id): id is string => typeof id === "string")
    : [];
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new HttpsError("failed-precondition", "Order does not contain valid requests.");
  const refs = ids.map((id) => db.collection("serviceRequests").doc(id));
  const requestSnapshots = await Promise.all(refs.map((requestRef) => requestRef.get()));
  if (
    requestSnapshots.some(
      (snapshot) =>
        !snapshot.exists ||
        snapshot.data()?.requesterId !== auth.uid ||
        snapshot.data()?.serviceType !== order.serviceType,
    )
  ) {
    throw new HttpsError(
      "failed-precondition",
      "Order requests are invalid or use different services.",
    );
  }
  const suppliedQuoteIds =
    data.priceQuoteIds &&
    typeof data.priceQuoteIds === "object" &&
    !Array.isArray(data.priceQuoteIds)
      ? (data.priceQuoteIds as Record<string, unknown>)
      : {};
  const quoteDetails = await Promise.all(
    requestSnapshots.map(async (snapshot) => {
      const requestData = snapshot.data()!;
      const quoteId =
        text(suppliedQuoteIds[snapshot.id], "price quote ID", 128, true) ??
        text(requestData.priceQuoteId, "price quote ID", 128, true);
      if (!quoteId) {
        throw new HttpsError(
          "failed-precondition",
          "Get a current price estimate for every request before broadcasting the group.",
        );
      }
      return assertCurrentPriceQuote(quoteId, auth.uid, parsePriceQuoteInput(requestData));
    }),
  );
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.bookingAgentId !== auth.uid)
      throw new HttpsError("permission-denied", "This order is not owned by your desk.");
    const currentOrder = snap.data()!;
    if (
      currentOrder.status !== "ready_to_broadcast" ||
      JSON.stringify(currentOrder.requestIds) !== JSON.stringify(ids)
    )
      throw new HttpsError("failed-precondition", "Order is not ready to broadcast.");
    const requests = await Promise.all(refs.map((requestRef) => tx.get(requestRef)));
    if (
      !requests.length ||
      requests.some(
        (s) =>
          !s.exists ||
          s.data()?.serviceType !== currentOrder.serviceType ||
          s.data()?.requesterId !== auth.uid ||
          s.data()?.status !== "grouped",
      )
    )
      throw new HttpsError(
        "failed-precondition",
        "Order requests are invalid or use different services.",
      );
    tx.update(ref, {
      status: "broadcast",
      broadcastAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    refs.forEach((requestRef, index) => {
      const quote = quoteDetails[index];
      tx.update(requestRef, {
        orderId,
        status: "broadcast",
        priceQuoteId: quote.quoteId,
        quoteMinimumTotalKobo: quote.minimumTotalKobo,
        quoteMaximumTotalKobo: quote.maximumTotalKobo,
        quoteEquipmentCount: quote.equipmentCount,
        quoteExpiresAtMs: quote.expiresAtMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  });
  return { orderId, status: "broadcast" };
});

export const cancelOrder = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent", "operations", "admin"]);
  const orderId = text((request.data as Record<string, unknown>)?.orderId, "order ID", 128)!;
  const ref = db.collection("orders").doc(orderId);
  let requestIds: string[] = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (
      !snap.exists ||
      (roleOf(auth) === "booking_agent" && snap.data()?.bookingAgentId !== auth.uid)
    )
      throw new HttpsError("permission-denied", "You cannot cancel this order.");
    const order = snap.data()!;
    requestIds = Array.isArray(order.requestIds)
      ? order.requestIds.filter((id): id is string => typeof id === "string")
      : [];
    if (["completed", "verified", "paid"].includes(String(order.status)))
      throw new HttpsError("failed-precondition", "Completed orders cannot be cancelled.");
    tx.update(ref, {
      status: "cancelled",
      cancelledBy: auth.uid,
      cancelledAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  for (const requestId of requestIds) {
    const request = await db.doc(`serviceRequests/${requestId}`).get();
    if (!request.exists) continue;
    await deliverUserNotification({
      userIds: [
        request.data()?.requesterId,
        request.data()?.claimedByOwnerId,
        request.data()?.assignedOperatorId,
      ],
      title: "Grouped order cancelled",
      body: "A grouped service order was cancelled.",
      type: "order_cancelled",
      requestId,
    });
  }
  return { orderId, status: "cancelled" };
});
export const updateServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const ref = db.doc(`serviceRequests/${requestId}`);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.requesterId !== auth.uid)
    throw new HttpsError("permission-denied", "This request is not yours.");
  const updates = {
    location: text(data.location, "location", 300)!,
    requestedDate: text(data.requestedDate, "requested date", 40)!,
    notes: text(data.notes, "notes", 2000, true) ?? null,
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.update(updates);
  return { requestId, status: "updated" };
});
export const updateBookingOrder = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const data = request.data as Record<string, unknown>;
  const orderId = text(data.orderId, "order ID", 128)!;
  const ref = db.doc(`orders/${orderId}`);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.bookingAgentId !== auth.uid)
    throw new HttpsError("permission-denied", "This order is not yours.");
  await ref.update({
    dispatchDate: text(data.dispatchDate, "dispatch date", 40)!,
    notes: text(data.notes, "notes", 2000, true) ?? null,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { orderId, status: "updated" };
});

export const verifyServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const verifierRole = requireRole(auth, ["booking_agent", "operations", "admin"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const exceptionReason = text(data.exceptionReason, "verification exception reason", 1000, true);
  let auditData: ReturnType<typeof getVerificationAuditData>;
  try {
    auditData = getVerificationAuditData(verifierRole, exceptionReason);
  } catch (error) {
    throw new HttpsError(
      "failed-precondition",
      error instanceof Error ? error.message : "The verification action is not permitted.",
    );
  }
  const ref = db.collection("serviceRequests").doc(requestId);
  const paymentRef = db.collection("payments").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  let alreadyVerified = false;
  await db.runTransaction(async (tx) => {
    const [snap, paymentSnap] = await Promise.all([tx.get(ref), tx.get(paymentRef)]);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    if (roleOf(auth) === "booking_agent" && current.requesterId !== auth.uid)
      throw new HttpsError("permission-denied", "This request is not owned by your desk.");
    if (current.status === "verified" && paymentSnap.exists) {
      alreadyVerified = true;
      return;
    }
    if (current.status !== "completed")
      throw new HttpsError("failed-precondition", "Only completed work can be verified.");
    if (paymentSnap.exists)
      throw new HttpsError("already-exists", "An invoice already exists for this request.");
    let invoice: ReturnType<typeof buildInvoiceRecord>;
    try {
      invoice = buildInvoiceRecord(requestId, current.settlementSnapshot);
    } catch (error) {
      throw new HttpsError(
        "failed-precondition",
        error instanceof Error ? error.message : "The request has no valid price snapshot.",
      );
    }
    tx.create(paymentRef, {
      ...invoice,
      orderId: current.orderId ?? null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    tx.update(ref, {
      status: "verified",
      verifiedBy: auth.uid,
      verifiedAt: FieldValue.serverTimestamp(),
      verificationException: auditData.isException,
      verificationExceptionReason: auditData.reason,
      verifiedByRole: auditData.verifierRole,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.verified", {
      paymentId: requestId,
      amountKobo: invoice.amountKobo,
      verificationException: auditData.isException,
      verificationExceptionReason: auditData.reason,
    });
    recipients = [current.claimedByOwnerId, current.assignedOperatorId];
  });
  if (alreadyVerified) return { requestId, status: "verified", paymentId: requestId };
  await deliverUserNotification({
    userIds: recipients,
    title: "Service job verified",
    body: "The completed work was verified. The booking agent can now pay the invoice.",
    type: "service_request_verified",
    requestId,
  });
  return { requestId, status: "verified", paymentId: requestId };
});

export const initializeInvoicePayment = onCall(
  { region: "us-central1", secrets: [PAYSTACK_SECRET_KEY] },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["booking_agent"]);
    const paymentId = text(
      (request.data as Record<string, unknown> | undefined)?.paymentId,
      "payment ID",
      128,
    )!;
    const paymentRef = db.doc(`payments/${paymentId}`);
    let payment!: FirebaseFirestore.DocumentData;
    let reference = "";
    let attempt = 0;
    let existingCheckoutUrl: string | null = null;
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(paymentRef);
      if (!snapshot.exists) throw new HttpsError("not-found", "Invoice was not found.");
      payment = snapshot.data()!;
      if (payment.bookingAgentId !== auth.uid)
        throw new HttpsError("permission-denied", "This invoice is not assigned to your account.");
      if (payment.status === "paid")
        throw new HttpsError("failed-precondition", "This invoice has already been paid.");
      if (!["pending", "failed", "processing"].includes(payment.status))
        throw new HttpsError("failed-precondition", "This invoice is not available for payment.");
      if (!Number.isSafeInteger(payment.amountKobo) || payment.amountKobo <= 0)
        throw new HttpsError("failed-precondition", "This invoice has an invalid amount.");
      if (payment.status === "processing" && typeof payment.checkoutUrl === "string") {
        existingCheckoutUrl = payment.checkoutUrl;
        reference = payment.paymentReference;
        return;
      }
      if (payment.status === "processing")
        throw new HttpsError("aborted", "Payment checkout is already being prepared.");
      attempt = Number.isSafeInteger(payment.paymentAttempts) ? payment.paymentAttempts : 0;
      reference = createPaymentReference(paymentId, attempt);
      tx.update(paymentRef, {
        status: "processing",
        paymentReference: reference,
        paymentReferences: FieldValue.arrayUnion(reference),
        paymentAttempts: attempt + 1,
        checkoutUrl: null,
        failedAt: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    if (existingCheckoutUrl) {
      return {
        authorizationUrl: existingCheckoutUrl,
        accessCode: "",
        reference,
      };
    }

    try {
      const payer = await getAuth().getUser(auth.uid);
      if (!payer.email)
        throw new HttpsError(
          "failed-precondition",
          "Add an email address before paying an invoice.",
        );
      const checkout = await new PaystackClient(PAYSTACK_SECRET_KEY.value()).initializeTransaction({
        email: payer.email,
        amount: payment.amountKobo,
        reference,
        metadata: { paymentId, paymentAttempt: String(attempt) },
      });
      await paymentRef.update({
        checkoutUrl: checkout.authorizationUrl,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return checkout;
    } catch (error) {
      const safeToRetry =
        error instanceof HttpsError || (error instanceof PaystackApiError && error.definitive);
      if (safeToRetry) {
        await db.runTransaction(async (tx) => {
          const current = await tx.get(paymentRef);
          if (
            current.exists &&
            current.data()?.status === "processing" &&
            current.data()?.paymentReference === reference
          ) {
            tx.update(paymentRef, {
              status: "pending",
              checkoutUrl: null,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        });
      } else {
        logger.error("Paystack checkout initialization outcome is uncertain.", {
          paymentId,
          reference,
        });
        throw new HttpsError(
          "unavailable",
          "Checkout status is being confirmed. Check this invoice again before retrying.",
        );
      }
      if (error instanceof HttpsError) throw error;
      if (error instanceof PaystackApiError) throw new HttpsError("unavailable", error.message);
      throw error;
    }
  },
);

export const paystackWebhook = onRequest(
  { region: "us-central1", secrets: [PAYSTACK_SECRET_KEY] },
  async (request, response) => {
    if (request.method !== "POST") {
      response.status(405).send("Method not allowed.");
      return;
    }
    if (
      !verifyPaystackWebhookSignature(
        request.rawBody,
        request.get("x-paystack-signature"),
        PAYSTACK_SECRET_KEY.value(),
      )
    ) {
      response.status(401).send("Invalid webhook signature.");
      return;
    }
    const event = request.body as Record<string, unknown> | undefined;
    const eventType = typeof event?.event === "string" ? event.event : undefined;
    if (
      !event ||
      !eventType ||
      !["charge.success", "charge.failed", "transfer.success", "transfer.failed"].includes(
        eventType,
      )
    ) {
      response.status(200).send("Event ignored.");
      return;
    }
    const data =
      event.data && typeof event.data === "object" && !Array.isArray(event.data)
        ? (event.data as Record<string, unknown>)
        : null;
    if (!data || typeof data.reference !== "string") {
      response.status(400).send("Invalid payment event.");
      return;
    }

    try {
      if (eventType === "transfer.success" || eventType === "transfer.failed") {
        const verifiedTransfer = await new PaystackClient(
          PAYSTACK_SECRET_KEY.value(),
        ).verifyTransfer(data.reference);
        const transferSucceeded = verifiedTransfer.status === "success";
        const transferFailed = ["failed", "reversed"].includes(verifiedTransfer.status);
        if (
          verifiedTransfer.reference !== data.reference ||
          (eventType === "transfer.success" && !transferSucceeded) ||
          (eventType === "transfer.failed" && !transferFailed)
        ) {
          response.status(200).send("Transfer event is not the current provider status.");
          return;
        }
        const payouts = await db
          .collection("payouts")
          .where("transferReference", "==", data.reference)
          .limit(1)
          .get();
        if (payouts.empty) {
          response.status(200).send("No matching payout.");
          return;
        }
        const payoutRef = payouts.docs[0].ref;
        const payout = payouts.docs[0].data();
        const walletRef = db.doc(`wallets/${payout.userId}`);
        const holdRef = walletRef.collection("transactions").doc(`payout_hold_${payoutRef.id}`);
        await db.runTransaction(async (tx) => {
          const [currentPayout, walletSnapshot, holdSnapshot] = await Promise.all([
            tx.get(payoutRef),
            tx.get(walletRef),
            tx.get(holdRef),
          ]);
          if (!currentPayout.exists || currentPayout.data()?.status !== "processing") return;
          if (currentPayout.data()?.transferReference !== data.reference) return;
          const amountKobo = currentPayout.data()?.amountKobo;
          if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0)
            throw new PaymentVerificationError("Payout amount is invalid.");
          if (
            !holdSnapshot.exists ||
            holdSnapshot.data()?.amountKobo !== amountKobo ||
            holdSnapshot.data()?.type !== "withdrawal_hold"
          )
            throw new PaymentVerificationError("Payout hold was not found.");
          const succeeded = transferSucceeded;
          const nextBalance = applyPayoutOutcome(
            readWalletBalanceInKobo(walletSnapshot.data() ?? {}),
            amountKobo,
            succeeded ? "success" : "failed",
          );
          tx.update(walletRef, {
            ...nextBalance,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.update(payoutRef, {
            status: succeeded ? "completed" : "failed",
            completedAt: succeeded ? FieldValue.serverTimestamp() : null,
            failedAt: succeeded ? null : FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.create(
            walletRef
              .collection("transactions")
              .doc(
                succeeded ? `payout_settlement_${payoutRef.id}` : `payout_release_${payoutRef.id}`,
              ),
            {
              payoutId: payoutRef.id,
              amountKobo,
              currency: "NGN",
              type: succeeded ? "withdrawal_settlement" : "withdrawal_release",
              status: "completed",
              createdAt: FieldValue.serverTimestamp(),
              schemaVersion: 1,
            },
          );
        });
        response.status(200).send("Payout status recorded.");
        return;
      }
      if (eventType === "charge.failed") {
        const failedPayments = await db
          .collection("payments")
          .where("paymentReference", "==", data.reference)
          .limit(1)
          .get();
        if (failedPayments.empty) {
          response.status(200).send("No matching payment attempt.");
          return;
        }
        const failedPaymentRef = failedPayments.docs[0].ref;
        await db.runTransaction(async (tx) => {
          const current = await tx.get(failedPaymentRef);
          if (
            current.exists &&
            current.data()?.status === "processing" &&
            current.data()?.paymentReference === data.reference
          ) {
            tx.update(failedPaymentRef, {
              status: "failed",
              failedAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        });
        response.status(200).send("Failed payment recorded.");
        return;
      }
      const transaction = await new PaystackClient(PAYSTACK_SECRET_KEY.value()).verifyTransaction(
        data.reference,
      );
      let paymentId: string;
      try {
        paymentId = getPaymentIdFromVerifiedTransaction(transaction);
      } catch (error) {
        if (!(error instanceof PaymentVerificationError)) throw error;
        response.status(400).send("Payment reference is not linked to an invoice.");
        return;
      }

      const paymentRef = db.doc(`payments/${paymentId}`);
      let alreadyPaid = false;
      await db.runTransaction(async (tx) => {
        const paymentSnapshot = await tx.get(paymentRef);
        if (!paymentSnapshot.exists) throw new PaymentVerificationError("Invoice was not found.");
        const payment = paymentSnapshot.data()!;
        if (!canApplyVerifiedPayment(String(payment.status))) {
          if (payment.status === "paid") {
            alreadyPaid = true;
            return;
          }
          throw new PaymentVerificationError("Invoice is not open for payment.");
        }
        assertVerifiedTransactionMatchesInvoice(
          {
            paymentId,
            paymentReference:
              typeof payment.paymentReference === "string"
                ? payment.paymentReference
                : createPaymentReference(paymentId),
            paymentReferences: Array.isArray(payment.paymentReferences)
              ? payment.paymentReferences
              : [],
            amountKobo: payment.amountKobo,
            currency: payment.currency,
          },
          transaction,
        );
        const settlement = validatePaymentSettlement(payment.settlement, payment.amountKobo);
        const walletRefs = [
          ...new Set(settlement.walletCredits.map((credit) => credit.userId)),
        ].map((userId) => db.doc(`wallets/${userId}`));
        const walletSnapshots = await Promise.all(walletRefs.map((ref) => tx.get(ref)));
        const wallets = new Map(
          walletRefs.map((ref, index) => [ref.id, walletSnapshots[index].data() ?? {}]),
        );
        const walletIncrements = new Map<string, number>();
        for (const credit of settlement.walletCredits) {
          const walletRef = db.doc(`wallets/${credit.userId}`);
          walletIncrements.set(
            credit.userId,
            (walletIncrements.get(credit.userId) ?? 0) + credit.amountKobo,
          );
          const transactionId = `${paymentId}_${credit.type}`;
          tx.create(walletRef.collection("transactions").doc(transactionId), {
            transactionId,
            paymentId,
            requestId: payment.requestId,
            amountKobo: credit.amountKobo,
            currency: "NGN",
            type: credit.type,
            status: "completed",
            createdAt: FieldValue.serverTimestamp(),
            schemaVersion: 2,
          });
        }
        for (const [userId, incrementKobo] of walletIncrements) {
          const wallet = wallets.get(userId)!;
          const balance = readWalletBalanceInKobo(wallet);
          tx.set(
            db.doc(`wallets/${userId}`),
            {
              userId,
              currency: "NGN",
              availableBalanceKobo: balance.availableBalanceKobo + incrementKobo,
              heldBalanceKobo: balance.heldBalanceKobo,
              totalBalanceKobo: balance.totalBalanceKobo + incrementKobo,
              updatedAt: FieldValue.serverTimestamp(),
              schemaVersion: 2,
            },
            { merge: true },
          );
        }
        const platformRef = db.doc(`platformLedger/${paymentId}`);
        tx.create(platformRef, {
          paymentId,
          requestId: payment.requestId,
          amountKobo: settlement.platformKobo,
          currency: "NGN",
          type: "platform_fee",
          providerFeeKobo: transaction.fees ?? null,
          providerReference: transaction.reference,
          createdAt: FieldValue.serverTimestamp(),
          schemaVersion: 1,
        });
        tx.update(paymentRef, {
          status: "paid",
          paymentReference: transaction.reference,
          providerTransactionId: transaction.id ?? null,
          providerFeeKobo: transaction.fees ?? null,
          paidAt: FieldValue.serverTimestamp(),
          failedAt: null,
          checkoutUrl: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(db.doc(`serviceRequests/${payment.requestId}`), {
          status: "paid",
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      response.status(200).send(alreadyPaid ? "Payment already processed." : "Payment recorded.");
    } catch (error) {
      if (error instanceof PaymentVerificationError) {
        response.status(400).send(error.message);
        return;
      }
      logger.error("Paystack payment processing failed.", error);
      response.status(500).send("Payment processing failed.");
    }
  },
);

export const getPayoutBanks = onCall(
  { region: "us-central1", secrets: [PAYSTACK_SECRET_KEY] },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["asset_owner", "operator", "booking_agent"]);
    return new PaystackClient(PAYSTACK_SECRET_KEY.value()).listBanks();
  },
);

export const savePayoutAccount = onCall(
  { region: "us-central1", secrets: [PAYSTACK_SECRET_KEY] },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["asset_owner", "operator", "booking_agent"]);
    const data = request.data as Record<string, unknown>;
    const bankCode = text(data.bankCode, "bank code", 10)!;
    const accountNumber = text(data.accountNumber, "account number", 10)!;
    if (!/^\d{3,10}$/.test(bankCode) || !/^\d{10}$/.test(accountNumber))
      throw new HttpsError(
        "invalid-argument",
        "Enter a valid bank code and 10-digit account number.",
      );
    const client = new PaystackClient(PAYSTACK_SECRET_KEY.value());
    const bank = (await client.listBanks()).find((item) => item.code === bankCode);
    if (!bank)
      throw new HttpsError("invalid-argument", "Choose an active bank from the bank list.");
    const verified = await client.resolveBankAccount(accountNumber, bankCode);
    if (verified.accountNumber !== accountNumber)
      throw new HttpsError("failed-precondition", "Paystack returned a different account number.");
    const profile = await db.doc(`users/${auth.uid}`).get();
    const name =
      typeof profile.data()?.fullName === "string"
        ? profile.data()!.fullName
        : (await getAuth().getUser(auth.uid)).displayName;
    if (!name?.trim())
      throw new HttpsError(
        "failed-precondition",
        "Complete your account name before adding a bank.",
      );
    const recipientCode = await client.createTransferRecipient({
      name: verified.accountName || name,
      accountNumber,
      bankCode,
    });
    await db.doc(`payoutAccounts/${auth.uid}`).set({
      userId: auth.uid,
      accountName: verified.accountName,
      accountNumberLast4: accountNumber.slice(-4),
      bankCode,
      bankName: bank.name,
      recipientCode,
      verifiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    return {
      userId: auth.uid,
      accountName: verified.accountName,
      accountNumberLast4: accountNumber.slice(-4),
      bankCode,
      bankName: bank.name,
    };
  },
);

export const requestWalletWithdrawal = onCall(
  { region: "us-central1", secrets: [PAYSTACK_SECRET_KEY] },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["asset_owner", "operator", "booking_agent"]);
    const data = request.data as Record<string, unknown>;
    const amountKobo = Number(data.amountKobo);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0)
      throw new HttpsError("invalid-argument", "Enter a valid withdrawal amount.");
    const walletRef = db.doc(`wallets/${auth.uid}`);
    const payoutAccountRef = db.doc(`payoutAccounts/${auth.uid}`);
    const payoutRef = db.collection("payouts").doc();
    const holdRef = walletRef.collection("transactions").doc(`payout_hold_${payoutRef.id}`);
    const payout = {
      payoutId: payoutRef.id,
      userId: auth.uid,
      amountKobo,
      currency: "NGN",
      status: "processing",
      transferReference: createWithdrawalReference(payoutRef.id),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    };
    let recipientCode = "";
    await db.runTransaction(async (tx) => {
      const [walletSnapshot, accountSnapshot] = await Promise.all([
        tx.get(walletRef),
        tx.get(payoutAccountRef),
      ]);
      if (!accountSnapshot.exists || typeof accountSnapshot.data()?.recipientCode !== "string")
        throw new HttpsError("failed-precondition", "Verify a payout bank account first.");
      recipientCode = accountSnapshot.data()!.recipientCode;
      const wallet = walletSnapshot.data() ?? {};
      let nextBalance;
      try {
        nextBalance = reservePayoutBalance(readWalletBalanceInKobo(wallet), amountKobo);
      } catch (error) {
        throw new HttpsError(
          "failed-precondition",
          error instanceof Error ? error.message : "Wallet funds are unavailable.",
        );
      }
      tx.set(
        walletRef,
        {
          userId: auth.uid,
          currency: "NGN",
          ...nextBalance,
          updatedAt: FieldValue.serverTimestamp(),
          schemaVersion: 2,
        },
        { merge: true },
      );
      tx.create(payoutRef, payout);
      tx.create(holdRef, {
        transactionId: holdRef.id,
        payoutId: payoutRef.id,
        amountKobo,
        currency: "NGN",
        type: "withdrawal_hold",
        status: "processing",
        createdAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
      });
    });

    try {
      const transfer = await new PaystackClient(PAYSTACK_SECRET_KEY.value()).initiateTransfer({
        amountKobo,
        recipientCode,
        reference: payout.transferReference,
        reason: `SolarShareX wallet withdrawal ${payoutRef.id}`,
      });
      await payoutRef.update({
        transferCode: transfer.transferCode,
        providerStatus: transfer.status,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { payoutId: payoutRef.id, status: "processing" };
    } catch (error) {
      if (!(error instanceof PaystackApiError && error.definitive)) {
        await payoutRef.update({
          providerStatus: "awaiting_confirmation",
          updatedAt: FieldValue.serverTimestamp(),
        });
        logger.error("Paystack transfer initiation outcome is uncertain.", {
          payoutId: payoutRef.id,
          reference: payout.transferReference,
        });
        throw new HttpsError(
          "unavailable",
          "Transfer status is being confirmed. Your balance remains reserved while we verify it.",
        );
      }
      await db.runTransaction(async (tx) => {
        const [currentPayout, walletSnapshot] = await Promise.all([
          tx.get(payoutRef),
          tx.get(walletRef),
        ]);
        if (!currentPayout.exists || currentPayout.data()?.status !== "processing") return;
        const wallet = walletSnapshot.data() ?? {};
        let nextBalance;
        try {
          nextBalance = applyPayoutOutcome(readWalletBalanceInKobo(wallet), amountKobo, "failed");
        } catch (balanceError) {
          throw new HttpsError(
            "internal",
            balanceError instanceof Error
              ? balanceError.message
              : "Could not release withdrawal hold.",
          );
        }
        tx.update(walletRef, { ...nextBalance, updatedAt: FieldValue.serverTimestamp() });
        tx.update(payoutRef, {
          status: "failed",
          failureReason: "Transfer could not be initiated.",
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.create(walletRef.collection("transactions").doc(`payout_release_${payoutRef.id}`), {
          payoutId: payoutRef.id,
          amountKobo,
          currency: "NGN",
          type: "withdrawal_release",
          status: "completed",
          createdAt: FieldValue.serverTimestamp(),
          schemaVersion: 1,
        });
      });
      if (error instanceof PaystackApiError) throw new HttpsError("unavailable", error.message);
      throw error;
    }
  },
);

export const adminListRecords = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["operations", "admin"]);
  let input;
  try {
    input = parseAdminListInput(request.data);
  } catch (error) {
    throw new HttpsError(
      "invalid-argument",
      error instanceof Error ? error.message : "Admin list request is invalid.",
    );
  }
  const definition = ADMIN_COLLECTIONS[input.collection];
  let query: FirebaseFirestore.Query = definition.collectionGroup
    ? db.collectionGroup(input.collection)
    : db.collection(input.collection);
  for (const [field, value] of Object.entries(input.filters)) {
    query = query.where(field, "==", value);
  }
  const documentId = FieldPath.documentId();
  if (input.search && input.searchField) {
    query = query
      .where(input.searchField, ">=", input.search)
      .where(input.searchField, "<=", `${input.search}\uf8ff`)
      .orderBy(input.searchField, "asc")
      .orderBy(documentId, "asc");
  } else {
    query = query
      .orderBy(definition.orderField, definition.orderDirection)
      .orderBy(documentId, definition.orderDirection);
  }
  if (input.cursor) {
    const cursorPath = decodeAdminCursor(input.cursor);
    if (!isAdminCursorPath(input.collection, cursorPath)) {
      throw new HttpsError("invalid-argument", "Page cursor does not match this collection.");
    }
    const cursorSnapshot = await db.doc(cursorPath).get();
    if (!cursorSnapshot.exists) {
      throw new HttpsError("invalid-argument", "Page cursor has expired.");
    }
    query = query.startAfter(cursorSnapshot);
  }
  const snapshot = await query.limit(input.pageSize + 1).get();
  const hasMore = snapshot.docs.length > input.pageSize;
  const pageDocuments = snapshot.docs.slice(0, input.pageSize);
  const records = pageDocuments.map((document) => {
    const data = document.data();
    const record: Record<string, unknown> = {
      id: document.id,
      ...(input.collection === "workLogs"
        ? { equipmentId: document.ref.parent.parent?.id ?? null }
        : {}),
    };
    for (const field of definition.resultFields) {
      if (field in data) record[field] = serializeAdminRecordValue(data[field]);
    }
    return record;
  });
  const lastDocument = pageDocuments[pageDocuments.length - 1];
  return {
    records,
    nextCursor: hasMore && lastDocument ? encodeAdminCursor(lastDocument.ref.path) : null,
  };
});

function serializeAdminRecordValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(serializeAdminRecordValue);
  if (value && typeof value === "object") {
    const timestamp = value as { toDate?: () => Date };
    if (typeof timestamp.toDate === "function") return timestamp.toDate().toISOString();
  }
  return value;
}

export const createFarmerProfile = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const data = request.data as Record<string, unknown>;
  const name = text(data.name, "farmer name", 160)!;
  const phone = text(data.phone, "phone", 40)!;
  const community = text(data.community, "community", 160)!;
  const farmLocation = text(data.farmLocation, "farm location", 300)!;
  const hasLatitude = data.latitude != null && data.latitude !== "";
  const hasLongitude = data.longitude != null && data.longitude !== "";
  if (hasLatitude !== hasLongitude)
    throw new HttpsError("invalid-argument", "Provide both map coordinates or neither.");
  const latitude = hasLatitude ? Number(data.latitude) : undefined;
  const longitude = hasLongitude ? Number(data.longitude) : undefined;
  if (
    hasLatitude &&
    (!Number.isFinite(latitude) ||
      latitude! < -90 ||
      latitude! > 90 ||
      !Number.isFinite(longitude) ||
      longitude! < -180 ||
      longitude! > 180)
  )
    throw new HttpsError("invalid-argument", "Map coordinates are invalid.");
  const hasCoordinates = hasLatitude && hasLongitude;
  const farmSize = text(data.farmSize, "farm size", 80, true);
  const notes = text(data.notes, "notes", 1000, true);
  const ref = db.collection("farmers").doc();
  await ref.create({
    farmerId: ref.id,
    bookingAgentId: auth.uid,
    name,
    phone,
    community,
    farmLocation,
    ...(hasCoordinates
      ? { latitude, longitude, locationSource: "device" }
      : { locationSource: "manual" }),
    farmSize: farmSize ?? null,
    notes: notes ?? null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  });
  return { farmerId: ref.id };
});

export const createEquipment = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  await requireRoleWithProfileFallback(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const name = text(data.name, "equipment name", 160)!;
  if (["null", "undefined"].includes(name.toLowerCase()))
    throw new HttpsError("invalid-argument", "Enter a valid equipment name.");
  const type = text(data.type, "equipment type", 80)!;
  let pricePerHectareNgn: number;
  try {
    pricePerHectareNgn = validateEquipmentRateNgn(data.pricePerHectareNgn);
  } catch {
    throw new HttpsError(
      "invalid-argument",
      "Equipment price must be a whole NGN amount from 4000 to 9000 per hectare.",
    );
  }
  const specification = text(data.specification, "specification", 300)!;
  const location = text(data.location, "location", 300)!;
  const imageUrl = text(data.imageUrl, "equipment image", 1000)!;
  const ownershipProofUrl = text(data.ownershipProofUrl, "ownership proof", 1000)!;
  const instructions = text(data.instructions, "operating instructions", 4000, true);
  const operatorId = text(data.operatorId, "operator ID", 128, true);
  let operatorName: string | null = null;
  if (operatorId) {
    const operator = await db.doc(`users/${operatorId}`).get();
    if (
      !operator.exists ||
      operator.data()?.role !== "operator" ||
      operator.data()?.verificationStatus !== "approved"
    )
      throw new HttpsError("failed-precondition", "Choose an approved operator.");
    operatorName =
      typeof data.operatorName === "string" && data.operatorName.trim()
        ? data.operatorName.trim()
        : typeof operator.data()?.fullName === "string"
          ? operator.data()?.fullName
          : null;
  }
  const iotDeviceName = text(data.iotDeviceName, "IoT device name", 160)!;
  if (["null", "undefined"].includes(iotDeviceName.toLowerCase()))
    throw new HttpsError("invalid-argument", "Enter a valid IoT device name.");
  if (data.iotConnected !== true)
    throw new HttpsError("failed-precondition", "Connect an IoT device before saving equipment.");
  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  )
    throw new HttpsError("invalid-argument", "The connected IoT location is invalid.");
  const rawTelemetry = data.iotTelemetry;
  if (!rawTelemetry || typeof rawTelemetry !== "object" || Array.isArray(rawTelemetry))
    throw new HttpsError("failed-precondition", "The connected IoT telemetry is missing.");
  const telemetry = rawTelemetry as Record<string, unknown>;
  const ref = db.collection("equipment").doc();
  await ref.create({
    equipmentId: ref.id,
    ownerId: auth.uid,
    name,
    type,
    pricePerHectareNgn,
    specification,
    location,
    latitude,
    longitude,
    iotConnected: true,
    iotDeviceName,
    ...(operatorId
      ? { operatorId, operatorName }
      : { operatorId: null, operatorName: null, ownerOperated: true }),
    iotTelemetry: {
      location: { latitude, longitude },
      ...baanoolStatusFields(telemetry),
      powerState:
        telemetry.powerState === "on" || telemetry.powerState === "off"
          ? telemetry.powerState
          : "unknown",
      acc: text(telemetry.acc, "ACC state", 80, true) ?? null,
      gsmSignal: text(telemetry.gsmSignal, "GSM signal", 40, true) ?? null,
      reportedAt: typeof telemetry.reportedAt === "string" ? telemetry.reportedAt : null,
      observedAt: new Date().toISOString(),
      source: "BAANOO IoT portal",
    },
    imageUrl,
    ownershipProofUrl,
    instructions: instructions ?? null,
    status: "available",
    availabilityStatus: "available",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  });
  return { equipmentId: ref.id };
});

export const updateEquipmentPrice = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
  const equipmentRef = db.doc(`equipment/${equipmentId}`);
  const equipment = await equipmentRef.get();
  if (!equipment.exists) throw new HttpsError("not-found", "Equipment could not be found.");

  let update: { pricePerHectareNgn: number };
  try {
    update = validateEquipmentPriceUpdate({
      equipmentOwnerId: equipment.data()?.ownerId,
      requesterId: auth.uid,
      pricePerHectareNgn: data.pricePerHectareNgn,
    });
  } catch (error) {
    if (error instanceof EquipmentPriceUpdateError) throw new HttpsError(error.code, error.message);
    throw error;
  }

  await equipmentRef.update({
    ...update,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { equipmentId, ...update };
});

export const notifyEquipmentTelemetryChanges = onDocumentUpdated(
  { region: "us-central1", document: "equipment/{equipmentId}" },
  async (event) => {
    const change = event.data;
    if (!change) return;

    const before = change.before.data();
    const after = change.after.data();
    const changedFields = getChangedTelemetryFields(before.iotTelemetry, after.iotTelemetry);
    if (!changedFields.length) return;

    const notification = buildEquipmentTelemetryNotification({
      equipmentId: event.params.equipmentId,
      equipmentName: after.name,
      ownerId: after.ownerId,
      operatorId: after.operatorId,
      changedFields,
    });
    if (!notification.userIds.length) return;

    await deliverUserNotification({ ...notification, idempotencyKey: event.id });
  },
);

export const updateEquipmentAvailability = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
  const availabilityStatus = text(data.availabilityStatus, "availability status", 16)!;
  if (!["available", "unavailable"].includes(availabilityStatus))
    throw new HttpsError("invalid-argument", "Choose available or unavailable.");
  const ref = db.doc(`equipment/${equipmentId}`);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.data()?.ownerId !== auth.uid)
    throw new HttpsError("permission-denied", "This equipment is not owned by your account.");
  await ref.update({
    availabilityStatus,
    status: availabilityStatus,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { equipmentId, availabilityStatus };
});

export const refreshBaanoolEquipmentTelemetry = onCall(
  { region: "us-central1" },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["asset_owner"]);
    const data = request.data as Record<string, unknown>;
    const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
    const ref = db.doc(`equipment/${equipmentId}`);
    const snapshot = await ref.get();
    if (!snapshot.exists || snapshot.data()?.ownerId !== auth.uid)
      throw new HttpsError("permission-denied", "This equipment is not owned by your account.");
    const equipment = snapshot.data()!;
    if (equipment.iotConnected !== true || typeof equipment.iotDeviceName !== "string")
      throw new HttpsError("failed-precondition", "This equipment is not connected to IoT.");

    const telemetryUpdate = buildBaanoolTelemetryUpdate(data.iotTelemetry);
    await persistBaanoolEquipmentTelemetry(db, equipmentId, auth.uid, telemetryUpdate);
    return { equipmentId, refreshed: true };
  },
);

function isDuplicateBaanoolPollTaskError(error: unknown): boolean {
  return isRecord(error) && error.code === "functions/task-already-exists";
}

export const scheduleBaanoolEquipmentPolls = onSchedule(
  {
    schedule: "every 1 minutes",
    timeZone: "UTC",
    region: "us-central1",
    retryCount: 3,
    minBackoffSeconds: 30,
    maxBackoffSeconds: 300,
  },
  async (event: ScheduledEvent) => {
    const scheduledAt = Date.parse(event.scheduleTime);
    if (!Number.isFinite(scheduledAt)) {
      throw new Error("BAANOO poll schedule time is invalid.");
    }

    const minuteStart = Math.floor(scheduledAt / 60_000) * 60_000;
    const minute = new Date(minuteStart);
    const minuteKey = minute.toISOString().replace(/[:.]/g, "-");
    const markerRef = db.doc(`scheduledBaanoolPolls/${minuteKey}`);
    const shouldEnqueue = await db.runTransaction(async (transaction) => {
      const marker = await transaction.get(markerRef);
      if (marker.exists && marker.data()?.status === "enqueued") return false;
      if (!marker.exists) {
        transaction.create(markerRef, {
          status: "enqueuing",
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      return true;
    });
    if (!shouldEnqueue) return;

    const taskQueue = getFunctions().taskQueue<{ minuteKey: string }>(
      "pollConnectedBaanoolEquipment",
    );
    for (const offsetMilliseconds of [0, 30_000]) {
      const scheduleTime = new Date(minuteStart + offsetMilliseconds);
      const taskId = createHash("sha256")
        .update(`baanool-poll:${minuteKey}:${offsetMilliseconds}`)
        .digest("hex");
      try {
        await taskQueue.enqueue(
          { minuteKey },
          {
            id: taskId,
            scheduleTime,
            dispatchDeadlineSeconds: 600,
          },
        );
      } catch (error) {
        if (!isDuplicateBaanoolPollTaskError(error)) throw error;
      }
    }

    await db.runTransaction(async (transaction) => {
      transaction.update(markerRef, {
        status: "enqueued",
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    logger.info("Scheduled BAANOO poll tasks", { minuteKey });
  },
);

type ConnectedBaanoolEquipment = {
  equipmentId: string;
  equipmentName: string;
  ownerId: string;
};

type BaanoolPollResponse = {
  requestId?: unknown;
  results?: unknown;
};

export const pollConnectedBaanoolEquipment = onTaskDispatched<{ minuteKey: string }>(
  {
    region: "us-central1",
    maxInstances: 1,
    concurrency: 1,
    timeoutSeconds: 540,
    rateLimits: { maxConcurrentDispatches: 1, maxDispatchesPerSecond: 1 },
    retryConfig: {
      maxAttempts: 3,
      minBackoffSeconds: 30,
      maxBackoffSeconds: 300,
    },
  },
  async (request) => {
    const minuteKey = request.data.minuteKey;
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(minuteKey)) {
      throw new Error("BAANOO poll task key is invalid.");
    }

    const equipmentSnapshot = await db
      .collection("equipment")
      .where("iotConnected", "==", true)
      .get();
    const connectedEquipment: ConnectedBaanoolEquipment[] = [];
    for (const document of equipmentSnapshot.docs) {
      const equipment = document.data();
      if (equipment.iotConnected !== true) continue;
      if (
        typeof equipment.ownerId !== "string" ||
        !equipment.ownerId.trim() ||
        typeof equipment.iotDeviceName !== "string" ||
        !equipment.iotDeviceName.trim()
      ) {
        logger.warn("Skipping connected equipment with incomplete IoT configuration", {
          minuteKey,
          equipmentId: document.id,
          errorCode: "invalid_equipment_config",
        });
        continue;
      }
      connectedEquipment.push({
        equipmentId: document.id,
        equipmentName: equipment.iotDeviceName.trim(),
        ownerId: equipment.ownerId,
      });
    }

    logger.info("BAANOO poll task started", {
      minuteKey,
      connectedEquipmentCount: connectedEquipment.length,
    });
    if (connectedEquipment.length === 0) {
      logger.info("No connected BAANOO equipment to poll", {
        minuteKey,
        connectedEquipmentCount: 0,
      });
      return;
    }

    const idTokenClient = await baanoolPollAuth.getIdTokenClient(BAANOO_POLL_URL);
    let hasRetryableDeviceFailure = false;
    for (let offset = 0; offset < connectedEquipment.length; offset += BAANOO_POLL_BATCH_SIZE) {
      const batch = connectedEquipment.slice(offset, offset + BAANOO_POLL_BATCH_SIZE);
      const batchNumber = Math.floor(offset / BAANOO_POLL_BATCH_SIZE) + 1;
      const requestStartedAt = Date.now();
      logger.info("BAANOO poll request started", {
        minuteKey,
        batchNumber,
        batchSize: batch.length,
      });
      const response = await idTokenClient
        .request<BaanoolPollResponse>({
          url: BAANOO_POLL_URL,
          method: "POST",
          headers: { "x-baanool-poll": "1" },
          data: {
            action: "poll",
            devices: batch.map(({ equipmentId, equipmentName }) => ({
              equipmentId,
              equipmentName,
            })),
          },
          timeout: 70_000,
        })
        .catch((error: unknown) => {
          const errorCode =
            isRecord(error) &&
            typeof error.code === "string" &&
            /^[A-Za-z0-9_-]{1,64}$/.test(error.code)
              ? error.code
              : "request_failed";
          logger.error("BAANOO poll endpoint request failed", {
            minuteKey,
            batchNumber,
            batchSize: batch.length,
            durationMs: Date.now() - requestStartedAt,
            errorCode,
          });
          throw error;
        });
      const responseRequestId =
        isRecord(response.data) && typeof response.data.requestId === "string"
          ? response.data.requestId
          : null;
      const responseResultCount =
        isRecord(response.data) && Array.isArray(response.data.results)
          ? response.data.results.length
          : null;
      logger.info("BAANOO poll response received", {
        minuteKey,
        batchNumber,
        statusCode: response.status,
        requestId: responseRequestId,
        resultCount: responseResultCount,
        durationMs: Date.now() - requestStartedAt,
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`BAANOO poll endpoint returned status ${response.status}.`);
      }
      if (!isRecord(response.data) || !Array.isArray(response.data.results)) {
        throw new Error("BAANOO poll endpoint returned an invalid response.");
      }

      const requestId = responseRequestId;
      const resultsByEquipment = new Map<string, Record<string, unknown>>();
      for (const result of response.data.results) {
        if (isRecord(result) && typeof result.equipmentId === "string") {
          resultsByEquipment.set(result.equipmentId, result);
        }
      }

      let persistedCount = 0;
      let failedCount = 0;
      for (const equipment of batch) {
        const result = resultsByEquipment.get(equipment.equipmentId);
        if (!result) {
          failedCount += 1;
          logger.error("BAANOO poll response omitted an equipment result", {
            minuteKey,
            requestId,
            equipmentId: equipment.equipmentId,
            errorCode: "missing_result",
          });
          hasRetryableDeviceFailure = true;
          continue;
        }
        if (typeof result.errorCode === "string") {
          const errorCode = ["lock_timeout", "transient_portal_error", "portal_error"].includes(
            result.errorCode,
          )
            ? result.errorCode
            : "device_error";
          failedCount += 1;
          const failureReason =
            typeof result.failureReason === "string" && result.failureReason.length <= 64
              ? result.failureReason
              : "unknown";
          const failureStage =
            typeof result.failureStage === "string" && result.failureStage.length <= 64
              ? result.failureStage
              : "unknown";
          const deviceNameCandidates = Array.isArray(result.deviceNameCandidates)
            ? result.deviceNameCandidates
                .filter(
                  (candidate): candidate is string =>
                    typeof candidate === "string" && candidate.length <= 100,
                )
                .slice(0, 5)
            : undefined;
          const routeDiagnosticsVersion =
            typeof result.routeDiagnosticsVersion === "string" &&
            result.routeDiagnosticsVersion.length <= 64
              ? result.routeDiagnosticsVersion
              : "missing";
          const candidateCount = result.deviceNameCandidateCount;
          const deviceNameCandidateCount =
            typeof candidateCount === "number" &&
            Number.isInteger(candidateCount) &&
            candidateCount >= 0 &&
            candidateCount <= 5
              ? candidateCount
              : null;
          logger.error("BAANOO device poll failed", {
            minuteKey,
            requestId,
            equipmentId: equipment.equipmentId,
            iotDeviceName: equipment.equipmentName,
            errorCode,
            failureReason,
            failureStage,
            routeDiagnosticsVersion,
            deviceNameCandidateCount,
            ...(deviceNameCandidates ? { deviceNameCandidates } : {}),
          });
          if (result.retryable === true) hasRetryableDeviceFailure = true;
          continue;
        }

        try {
          const telemetryUpdate = buildBaanoolTelemetryUpdate(result.telemetry);
          await persistBaanoolEquipmentTelemetry(
            db,
            equipment.equipmentId,
            equipment.ownerId,
            telemetryUpdate,
          );
          persistedCount += 1;
        } catch (error) {
          if (!(error instanceof HttpsError)) throw error;
          failedCount += 1;
          logger.error("BAANOO telemetry persistence rejected", {
            minuteKey,
            requestId,
            equipmentId: equipment.equipmentId,
            errorCode: error.code,
          });
        }
      }
      logger.info("BAANOO poll batch completed", {
        minuteKey,
        batchNumber,
        requestId,
        requestedDeviceCount: batch.length,
        resultCount: responseResultCount,
        persistedCount,
        failedCount,
      });
    }

    if (hasRetryableDeviceFailure) {
      throw new Error("BAANOO poll task contains retryable device failures.");
    }
  },
);

export const seedBaanoolTestOwner = onCall({ region: "us-central1" }, async (request) => {
  const caller = requireAuth(request.auth);
  if (caller.uid !== BAANOO_TEST_OWNER_UID)
    throw new HttpsError(
      "permission-denied",
      "Only the designated BAANOO test account can initialize its test profile.",
    );
  const ownerUid = caller.uid;
  const testAuthUser = await getAuth().getUser(ownerUid);
  if (!testAuthUser.email)
    throw new HttpsError("failed-precondition", "The test owner account needs an email address.");
  if (testAuthUser.customClaims?.role && testAuthUser.customClaims.role !== "asset_owner")
    throw new HttpsError(
      "failed-precondition",
      "The selected account already has a non-test role.",
    );

  const userRef = db.doc(`users/${ownerUid}`);
  const equipmentRef = db.doc(`equipment/${BAANOO_TEST_EQUIPMENT_ID}`);
  const [profile, equipment] = await Promise.all([userRef.get(), equipmentRef.get()]);
  if (
    profile.exists &&
    profile.data()?.isTestAccount !== true &&
    profile.data()?.role !== "asset_owner"
  )
    throw new HttpsError(
      "already-exists",
      "The selected UID already has a non-owner profile. Use a fresh test Auth account.",
    );
  if (
    equipment.exists &&
    (equipment.data()?.isTestAsset !== true || equipment.data()?.ownerId !== ownerUid)
  )
    throw new HttpsError(
      "already-exists",
      "The reserved BAANOO test equipment ID is already in use.",
    );

  const fullName =
    (profile.data()?.fullName as string | undefined) ||
    testAuthUser.displayName ||
    "SolarShareX IoT Test Owner";
  await Promise.all([
    userRef.set(
      {
        uid: ownerUid,
        email: testAuthUser.email,
        role: "asset_owner",
        fullName,
        ...(profile.exists
          ? {}
          : {
              phone: "TEST-NOT-A-PHONE",
              address: "TEST DATA ONLY — no physical address",
              governmentIdType: "TEST",
              governmentIdNumber: "TEST-NOT-A-REAL-ID",
              experience: "Synthetic profile for the BAANOO IoT portal integration test.",
            }),
        verificationStatus: "approved",
        onboardingStatus: "approved",
        isTestAccount: true,
        updatedAt: FieldValue.serverTimestamp(),
        ...(profile.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    ),
    equipmentRef.set(
      {
        equipmentId: BAANOO_TEST_EQUIPMENT_ID,
        ownerId: ownerUid,
        name: "Pump 1 (BAANOO IoT test)",
        type: "Irrigation pump",
        specification: "BAANOO 103A/B test device",
        location: "Kano State (7.531365, 8.999344)",
        latitude: 7.531365,
        longitude: 8.999344,
        status: "available",
        availabilityStatus: "available",
        iotConnected: true,
        iotDeviceName: "Pump 1",
        ownerOperated: true,
        operatorId: null,
        operatorName: null,
        iotTelemetry: {
          location: { latitude: 7.531365, longitude: 8.999344 },
          status: "offline",
          powerState: "off",
          acc: "Turn off (1hours+)",
          gsmSignal: "Weak",
          reportedAt: "2026-11-19 14:59:26",
          observedAt: new Date().toISOString(),
          source: "BAANOO IoT portal",
        },
        deviceProvider: "baanool",
        deviceName: "Pump 1",
        isTestAsset: true,
        updatedAt: FieldValue.serverTimestamp(),
        ...(equipment.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    ),
  ]);

  await getAuth().setCustomUserClaims(ownerUid, {
    ...testAuthUser.customClaims,
    role: "asset_owner",
    verificationStatus: "approved",
    isTestAccount: true,
  });
  await getAuth().updateUser(ownerUid, { displayName: fullName });
  return {
    ownerUid,
    equipmentId: BAANOO_TEST_EQUIPMENT_ID,
    email: testAuthUser.email,
  };
});

export const ingestBaanoolTestTelemetry = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  if (auth.token.isTestAccount !== true)
    throw new HttpsError("permission-denied", "Only the seeded test owner can sync this device.");

  if (!request.data || typeof request.data !== "object" || Array.isArray(request.data))
    throw new HttpsError("invalid-argument", "Telemetry payload is invalid.");
  const body = request.data as Record<string, unknown>;
  const location = body.location as Record<string, unknown> | undefined;
  const latitude = Number(location?.latitude);
  const longitude = Number(location?.longitude);
  const status = body.status;
  const acc = text(body.acc, "ACC state", 80)!;
  const gsmSignal = text(body.gsmSignal, "GSM signal", 40)!;
  const reportedAt = text(body.reportedAt, "report time", 80, true);
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    !["online", "offline", "unknown"].includes(String(status))
  )
    throw new HttpsError("invalid-argument", "Telemetry payload is invalid.");

  const equipmentRef = db.doc(`equipment/${BAANOO_TEST_EQUIPMENT_ID}`);
  const equipment = await equipmentRef.get();
  if (
    !equipment.exists ||
    equipment.data()?.isTestAsset !== true ||
    equipment.data()?.deviceProvider !== "baanool" ||
    equipment.data()?.ownerId !== auth.uid
  )
    throw new HttpsError("permission-denied", "This test account is not linked to Pump 1.");

  await equipmentRef.update({
    iotTelemetry: {
      location: { latitude, longitude },
      status,
      powerState:
        acc.toLowerCase().includes("turn off") || acc.toLowerCase().includes("off")
          ? "off"
          : acc.toLowerCase().includes("turn on") || acc.toLowerCase().includes("on")
            ? "on"
            : "unknown",
      acc,
      gsmSignal,
      ...(reportedAt ? { reportedAt } : {}),
      observedAt: new Date().toISOString(),
      source: "BAANOO IoT portal",
    },
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, equipmentId: BAANOO_TEST_EQUIPMENT_ID };
});

export const createExternalOperatorInvitation = onCall(
  { region: "us-central1" },
  async (request) => {
    const auth = requireAuth(request.auth);
    requireRole(auth, ["asset_owner"]);
    const data = request.data as Record<string, unknown>;
    const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
    const equipmentName = text(data.equipmentName, "equipment name", 160)!;
    const location = text(data.location, "equipment location", 300, true);
    const equipmentRef = db.doc(`equipment/${equipmentId}`);
    const ref = db.collection("operatorInvitations").doc();
    await db.runTransaction(async (tx) => {
      const equipment = await tx.get(equipmentRef);
      if (!equipment.exists || equipment.data()?.ownerId !== auth.uid)
        throw new HttpsError("permission-denied", "This equipment is not yours.");
      if (equipment.data()?.operatorId)
        throw new HttpsError("failed-precondition", "This equipment already has an operator.");
      if (equipment.data()?.pendingInvitationId)
        throw new HttpsError(
          "failed-precondition",
          "This equipment already has a pending operator invitation.",
        );
      tx.create(ref, {
        invitationId: ref.id,
        ownerId: auth.uid,
        ownerName: auth.token.name ?? null,
        operatorId: null,
        equipmentId,
        equipmentName,
        location: location ?? equipment.data()?.location ?? null,
        status: "sent",
        external: true,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.update(equipmentRef, {
        pendingInvitationId: ref.id,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return {
      invitationId: ref.id,
      status: "sent",
      inviteUrl: `/invite/${ref.id}`,
    };
  },
);

export const inviteOperator = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const operatorId = text(data.operatorId, "operator ID", 128)!;
  const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
  const equipmentRef = db.doc(`equipment/${equipmentId}`);
  const operatorRef = db.doc(`users/${operatorId}`);
  const ref = db.collection("operatorInvitations").doc();
  await db.runTransaction(async (tx) => {
    const [equipment, operator] = await Promise.all([tx.get(equipmentRef), tx.get(operatorRef)]);
    if (!equipment.exists || equipment.data()?.ownerId !== auth.uid)
      throw new HttpsError("permission-denied", "This equipment is not yours.");
    if (equipment.data()?.operatorId)
      throw new HttpsError("failed-precondition", "Remove the current operator first.");
    if (equipment.data()?.pendingInvitationId)
      throw new HttpsError(
        "failed-precondition",
        "This equipment already has a pending operator invitation.",
      );
    if (
      !operator.exists ||
      operator.data()?.role !== "operator" ||
      operator.data()?.verificationStatus !== "approved"
    )
      throw new HttpsError(
        "failed-precondition",
        "Only verified operators can be invited from the marketplace.",
      );
    tx.create(ref, {
      invitationId: ref.id,
      ownerId: auth.uid,
      ownerName: auth.token.name ?? null,
      operatorId,
      equipmentId,
      equipmentName: equipment.data()?.name ?? null,
      location: equipment.data()?.location ?? null,
      status: "sent",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.update(equipmentRef, {
      pendingInvitationId: ref.id,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  await deliverUserNotification({
    userIds: [operatorId],
    title: "New equipment invitation",
    body: "An asset owner invited you to manage equipment.",
    type: "operator_invitation",
    invitationId: ref.id,
  });
  return { invitationId: ref.id, status: "sent" };
});
export const respondToOperatorInvitation = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  if (roleOf(auth) !== "operator")
    throw new HttpsError("permission-denied", "Only an operator can respond to an invitation.");
  const data = request.data as Record<string, unknown>;
  const invitationId = text(data.invitationId, "invitation ID", 128)!;
  const decision = text(data.decision, "decision", 16)!;
  const ref = db.doc(`operatorInvitations/${invitationId}`);
  let ownerId: string | null = null;
  let accepted = false;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("permission-denied", "This invitation is not for you.");
    const inv = snap.data()!;
    const externalInvite = inv.external === true && inv.operatorId == null;
    if (!externalInvite && inv.operatorId !== auth.uid)
      throw new HttpsError("permission-denied", "Only an operator can accept an invitation.");
    if (roleOf(auth) !== "operator")
      throw new HttpsError("permission-denied", "Only an operator can accept an invitation.");
    if (typeof inv.equipmentId !== "string")
      throw new HttpsError("failed-precondition", "This invitation has no equipment.");
    const equipmentRef = db.doc(`equipment/${inv.equipmentId}`);
    const [profile, equipment] = await Promise.all([
      tx.get(db.doc(`users/${auth.uid}`)),
      tx.get(equipmentRef),
    ]);
    if (
      !equipment.exists ||
      equipment.data()?.ownerId !== inv.ownerId ||
      (equipment.data()?.operatorId && equipment.data()?.operatorId !== auth.uid) ||
      (equipment.data()?.pendingInvitationId &&
        equipment.data()?.pendingInvitationId !== invitationId)
    )
      throw new HttpsError(
        "failed-precondition",
        "This equipment is already assigned or has a different pending invitation.",
      );
    const verified =
      profile.data()?.verificationStatus === "approved" &&
      profile.data()?.onboardingStatus === "approved";
    const externalOnboardingSubmitted =
      externalInvite &&
      profile.data()?.verificationStatus === "pending" &&
      profile.data()?.onboardingStatus === "pending_review";
    if (!verified && !externalOnboardingSubmitted)
      throw new HttpsError(
        "failed-precondition",
        externalInvite
          ? "Submit operator onboarding before accepting this invitation."
          : "Complete operator onboarding and verification before accepting.",
      );
    if (inv.status !== "sent")
      throw new HttpsError("failed-precondition", "This invitation is no longer active.");
    ownerId = typeof inv.ownerId === "string" ? inv.ownerId : null;
    if (decision === "accepted") {
      tx.update(ref, {
        status: "accepted",
        operatorId: auth.uid,
        respondedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      tx.update(equipmentRef, {
        operatorId: auth.uid,
        operatorName: auth.token.name ?? null,
        ownerOperated: false,
        status: "assigned",
        pendingInvitationId: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (externalInvite) {
        if (typeof inv.ownerId === "string")
          tx.set(
            db.doc(`users/${auth.uid}`),
            { privateInvitationOwnerIds: FieldValue.arrayUnion(inv.ownerId) },
            { merge: true },
          );
      }
      accepted = true;
    } else if (decision === "declined") {
      if (externalInvite)
        throw new HttpsError(
          "failed-precondition",
          "This external invitation can only be accepted from its private link.",
        );
      tx.update(ref, {
        status: "declined",
        respondedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (equipment.data()?.pendingInvitationId === invitationId)
        tx.update(equipmentRef, {
          pendingInvitationId: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
    } else throw new HttpsError("invalid-argument", "Invalid decision.");
  });
  if (ownerId) {
    await deliverUserNotification({
      userIds: [ownerId],
      title: accepted ? "Operator accepted invitation" : "Operator declined invitation",
      body: accepted
        ? "The operator accepted your equipment invitation."
        : "The operator declined your equipment invitation.",
      type: "operator_invitation_response",
      invitationId,
    });
  }
  return { invitationId, status: decision };
});

export const sendOperatorInvitationMessage = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  if (!["asset_owner", "operator"].includes(String(roleOf(auth))))
    throw new HttpsError(
      "permission-denied",
      "This account cannot message an operator invitation.",
    );
  const data = request.data as Record<string, unknown>;
  const invitationId = text(data.invitationId, "invitation ID", 128)!;
  const body = text(data.body, "message", 4000)!;
  const invitationRef = db.doc(`operatorInvitations/${invitationId}`);
  const invitation = await invitationRef.get();
  if (!invitation.exists || invitation.data()?.status !== "accepted")
    throw new HttpsError("failed-precondition", "Accept the invitation before messaging.");
  const current = invitation.data()!;
  const participants = [current.ownerId, current.operatorId].filter(
    (id): id is string => typeof id === "string",
  );
  if (!participants.includes(auth.uid))
    throw new HttpsError("permission-denied", "You are not part of this invitation.");
  const messageRef = invitationRef.collection("messages").doc();
  await messageRef.create({
    messageId: messageRef.id,
    invitationId,
    senderId: auth.uid,
    body,
    createdAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  });
  await deliverUserNotification({
    userIds: participants.filter((id) => id !== auth.uid),
    title: "New operator invitation message",
    body: body.length > 120 ? `${body.slice(0, 117)}...` : body,
    type: "operator_invitation_message",
    invitationId,
  });
  return { invitationId, messageId: messageRef.id };
});

export const submitOnboarding = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const data = request.data as Record<string, unknown>;
  const role = text(data.role, "role", 32)!;
  if (!["asset_owner", "operator", "booking_agent"].includes(role))
    throw new HttpsError("invalid-argument", "Choose a supported role.");
  const fullName = text(data.fullName, "full name", 160)!;
  const phone = text(data.phone, "phone", 40)!;
  const address = text(data.address, "address", 300)!;
  const governmentIdType = text(data.governmentIdType, "ID type", 40)!;
  const governmentIdNumber = text(data.governmentIdNumber, "ID number", 120)!;
  const experience = text(data.experience, "experience", 1200, true);
  const notifications = data.notifications === true;
  const profileImageUrl = text(data.profileImageUrl, "profile image", 1000, true);
  const proofOfAddressUrl = text(data.proofOfAddressUrl, "proof of address", 1000, true);
  const governmentIdUrl = text(data.governmentIdUrl, "government ID upload", 1000, true);
  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);
  const profileRef = db.doc(`users/${auth.uid}`);
  const existingSnapshot = await profileRef.get();
  if (existingSnapshot.exists) {
    const existing = existingSnapshot.data()!;
    if (existing.role && existing.role !== role)
      throw new HttpsError("permission-denied", "Your account role cannot be changed here.");
    const hasExistingSubmission = Boolean(
      existing.verificationStatus || existing.onboardingStatus || existing.submittedAt,
    );
    if (hasExistingSubmission) {
      const feedbackFields = existing.verificationFeedback?.fields;
      const requestedFields = new Set(
        feedbackFields && typeof feedbackFields === "object" ? Object.keys(feedbackFields) : [],
      );
      const canResubmit =
        (existing.verificationStatus === "rejected" ||
          existing.onboardingStatus === "needs_resubmission") &&
        requestedFields.size > 0;
      if (!canResubmit)
        throw new HttpsError(
          "failed-precondition",
          "Verification details can only be changed when an admin requests corrections.",
        );

      const submittedFields: Array<[string, string, string | undefined]> = [
        ["fullName", "fullName", fullName],
        ["phone", "phone", phone],
        ["address", "address", address],
        ["governmentIdType", "governmentIdType", governmentIdType],
        ["governmentIdNumber", "governmentIdNumber", governmentIdNumber],
        ["governmentIdFile", "governmentIdUrl", governmentIdUrl],
        ["proofOfAddress", "proofOfAddressUrl", proofOfAddressUrl],
        ["profileImage", "profileImageUrl", profileImageUrl],
      ];
      for (const [reviewField, profileField, submittedValue] of submittedFields) {
        if (requestedFields.has(reviewField)) {
          if (submittedValue === undefined || existing[profileField] === submittedValue)
            throw new HttpsError(
              "failed-precondition",
              `Update the requested ${reviewField} field before resubmitting.`,
            );
        } else if (submittedValue !== undefined && existing[profileField] !== submittedValue) {
          throw new HttpsError(
            "permission-denied",
            "An admin must request a correction before this verification field can change.",
          );
        }
      }
    }
  }

  await profileRef.set(
    {
      uid: auth.uid,
      role,
      fullName,
      phone,
      address,
      latitude: Number.isFinite(latitude) ? latitude : null,
      longitude: Number.isFinite(longitude) ? longitude : null,
      governmentIdType,
      governmentIdNumber,
      ...(profileImageUrl ? { profileImageUrl } : {}),
      ...(proofOfAddressUrl ? { proofOfAddressUrl } : {}),
      ...(governmentIdUrl ? { governmentIdUrl } : {}),
      experience: experience ?? null,
      notifications,
      onboardingStatus: "pending_review",
      verificationStatus: "pending",
      verificationFeedback: FieldValue.delete(),
      submittedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 2,
    },
    { merge: true },
  );
  await db.doc(`users/${auth.uid}/preferences/workspace`).set(
    {
      role,
      notifications,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  const firebaseUser = await getAuth().getUser(auth.uid);
  await getAuth().setCustomUserClaims(auth.uid, {
    ...firebaseUser.customClaims,
    role,
    verificationStatus: "pending",
  });
  return { status: "pending_review" };
});

export const updateWorkspaceProfile = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const data = request.data as Record<string, unknown>;
  const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

  if ("fullName" in data) updates.fullName = text(data.fullName, "full name", 160)!;
  if ("phone" in data) updates.phone = text(data.phone, "phone", 40)!;
  if ("address" in data) updates.address = text(data.address, "address", 300)!;
  if ("experience" in data)
    updates.experience = text(data.experience, "experience", 1200, true) ?? null;
  if ("profileImageUrl" in data) {
    updates.profileImageUrl = text(data.profileImageUrl, "profile image", 1000, true) ?? null;
  }
  if ("proofOfAddressUrl" in data) {
    updates.proofOfAddressUrl =
      text(data.proofOfAddressUrl, "proof of address", 1000, true) ?? null;
  }
  for (const coordinate of ["latitude", "longitude"] as const) {
    if (coordinate in data) {
      const value = data[coordinate] == null ? null : Number(data[coordinate]);
      if (value !== null && !Number.isFinite(value))
        throw new HttpsError("invalid-argument", `Invalid ${coordinate}.`);
      updates[coordinate] = value;
    }
  }

  await db.doc(`users/${auth.uid}`).set(updates, { merge: true });
  if (typeof updates.fullName === "string")
    await getAuth().updateUser(auth.uid, { displayName: updates.fullName });
  return { status: "updated" };
});

export const reviewOnboarding = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["admin", "operations"]);
  const data = request.data as Record<string, unknown>;
  const userId = text(data.userId, "user ID", 128)!;
  const decision = text(data.decision, "decision", 16)!;
  if (!["approved", "rejected"].includes(decision))
    throw new HttpsError("invalid-argument", "Invalid review decision.");
  const allowedFields = new Set([
    "fullName",
    "phone",
    "address",
    "governmentIdType",
    "governmentIdNumber",
    "governmentIdFile",
    "profileImage",
    "proofOfAddress",
  ]);
  const rawReasons = data.fieldReasons;
  const fieldReasons: Record<string, string> = {};
  if (rawReasons && typeof rawReasons === "object" && !Array.isArray(rawReasons)) {
    for (const [field, value] of Object.entries(rawReasons as Record<string, unknown>)) {
      if (!allowedFields.has(field) || typeof value !== "string") continue;
      const reason = value.trim();
      if (reason) fieldReasons[field] = reason.slice(0, 500);
    }
  }
  if (decision === "rejected" && !Object.keys(fieldReasons).length)
    throw new HttpsError("invalid-argument", "Add a reason for at least one field to resubmit.");
  const userRef = db.doc(`users/${userId}`);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists) throw new HttpsError("not-found", "User was not found.");
  await userRef.set(
    {
      onboardingStatus: decision === "approved" ? "approved" : "needs_resubmission",
      verificationStatus: decision,
      verificationFeedback:
        decision === "approved"
          ? null
          : {
              fields: fieldReasons,
              requestedAt: FieldValue.serverTimestamp(),
              requestedBy: auth.uid,
            },
      reviewedBy: auth.uid,
      reviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  const reviewedUser = await getAuth().getUser(userId);
  await getAuth().setCustomUserClaims(userId, {
    ...reviewedUser.customClaims,
    role: userSnapshot.data()?.role ?? reviewedUser.customClaims?.role,
    verificationStatus: decision,
  });
  return { userId, status: decision };
});

export const createBookingOrder = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["booking_agent"]);
  const data = request.data as Record<string, unknown>;
  const ids = Array.isArray(data.requestIds)
    ? data.requestIds.filter((id): id is string => typeof id === "string" && id.length < 128)
    : [];
  if (!ids.length || ids.length > 100)
    throw new HttpsError("invalid-argument", "Select between 1 and 100 requests.");
  if (new Set(ids).size !== ids.length)
    throw new HttpsError("invalid-argument", "A request can only be grouped once.");
  const orderRef = db.collection("orders").doc();
  await db.runTransaction(async (tx) => {
    const refs = ids.map((id) => db.collection("serviceRequests").doc(id));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));
    if (
      snaps.some(
        (snap) =>
          !snap.exists ||
          snap.data()?.requesterId !== auth.uid ||
          snap.data()?.status !== "draft" ||
          Boolean(snap.data()?.orderId),
      )
    )
      throw new HttpsError(
        "failed-precondition",
        "Only ungrouped draft requests owned by this booking desk can be grouped.",
      );
    const first = snaps[0].data()!;
    if (snaps.some((snap) => snap.data()?.serviceType !== first.serviceType))
      throw new HttpsError("failed-precondition", "Grouped requests must use the same service.");
    tx.create(orderRef, {
      orderId: orderRef.id,
      bookingAgentId: auth.uid,
      requestIds: ids,
      serviceType: first.serviceType,
      status: "ready_to_broadcast",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      schemaVersion: 1,
    });
    refs.forEach((ref) =>
      tx.update(ref, {
        orderId: orderRef.id,
        status: "grouped",
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
  });
  return { orderId: orderRef.id, status: "ready_to_broadcast" };
});

export const claimServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data?.requestId, "request ID", 128)!;
  const equipmentId = text(data?.equipmentId, "equipment ID", 128)!;
  const ref = db.doc(`serviceRequests/${requestId}`);
  const feedRef = db.doc(`ownerRequestFeeds/${requestId}_${auth.uid}`);
  const equipmentRef = db.doc(`equipment/${equipmentId}`);
  let requesterId: string | null = null;
  let totalKobo = 0;
  await db.runTransaction(async (tx) => {
    const [snap, feedSnap, equipmentSnap, preferences] = await Promise.all([
      tx.get(ref),
      tx.get(feedRef),
      tx.get(equipmentRef),
      tx.get(db.doc(`users/${auth.uid}/preferences/workspace`)),
    ]);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    const feed = feedSnap.data();
    const matchedEquipmentIds = Array.isArray(feed?.eligibleEquipmentIds)
      ? feed.eligibleEquipmentIds
      : [];
    if (
      !feedSnap.exists ||
      feed?.ownerId !== auth.uid ||
      feed?.requestId !== requestId ||
      feed?.status !== "open" ||
      !matchedEquipmentIds.includes(equipmentId)
    )
      throw new HttpsError(
        "permission-denied",
        "This equipment is not eligible for the selected request.",
      );
    if (preferences.data()?.available === false)
      throw new HttpsError(
        "failed-precondition",
        "Set your account to available before claiming new work.",
      );
    if (current.status !== "broadcast")
      throw new HttpsError("failed-precondition", "This request is no longer available.");
    if (!equipmentSnap.exists || equipmentSnap.data()?.ownerId !== auth.uid)
      throw new HttpsError(
        "permission-denied",
        "The selected equipment does not belong to your account.",
      );
    const equipment = equipmentSnap.data()!;
    const latitude = Number(current.latitude);
    const longitude = Number(current.longitude);
    const equipmentLatitude = Number(equipment.latitude);
    const equipmentLongitude = Number(equipment.longitude);
    const matches = getEligibleEquipmentIdsForOwner(
      {
        serviceType: String(current.serviceType ?? ""),
        hectares: Number(current.hectares),
        latitude,
        longitude,
      },
      auth.uid,
      [
        {
          id: equipmentId,
          ownerId: auth.uid,
          type: typeof equipment.type === "string" ? equipment.type : undefined,
          availabilityStatus:
            typeof equipment.availabilityStatus === "string"
              ? equipment.availabilityStatus
              : undefined,
          status: typeof equipment.status === "string" ? equipment.status : undefined,
          iotConnected: equipment.iotConnected === true,
          latitude: equipment.latitude,
          longitude: equipment.longitude,
          pricePerHectareNgn: equipment.pricePerHectareNgn,
        },
      ],
      true,
    );
    if (
      !matches.includes(equipmentId) ||
      !Number.isFinite(equipmentLatitude) ||
      !Number.isFinite(equipmentLongitude)
    )
      throw new HttpsError(
        "failed-precondition",
        "This equipment is no longer available or eligible for the request.",
      );
    const operatorId = typeof equipment.operatorId === "string" ? equipment.operatorId : null;
    let operatorName: string | null =
      typeof equipment.operatorName === "string" ? equipment.operatorName : null;
    let agreementId: string | null = null;
    let operatorSharePercent = 0;
    if (operatorId) {
      const operatorSnap = await tx.get(db.doc(`users/${operatorId}`));
      if (
        !operatorSnap.exists ||
        operatorSnap.data()?.role !== "operator" ||
        operatorSnap.data()?.verificationStatus !== "approved"
      )
        throw new HttpsError(
          "failed-precondition",
          "The equipment's linked operator is no longer approved.",
        );
      operatorName =
        typeof operatorSnap.data()?.fullName === "string"
          ? operatorSnap.data()?.fullName
          : operatorName;
      const activeAgreementId = equipment.activeAssignmentAgreementId;
      if (typeof activeAgreementId !== "string" || !activeAgreementId.trim())
        throw new HttpsError(
          "failed-precondition",
          "A signed equipment agreement is required before claiming this request.",
        );
      const agreementSnap = await tx.get(db.doc(`assignmentAgreements/${activeAgreementId}`));
      const agreement = agreementSnap.data();
      if (
        !agreementSnap.exists ||
        agreement?.status !== "locked" ||
        agreement?.locked !== true ||
        agreement?.equipmentId !== equipmentId ||
        agreement?.ownerId !== auth.uid ||
        agreement?.operatorId !== operatorId
      )
        throw new HttpsError(
          "failed-precondition",
          "The equipment needs a signed, current owner/operator agreement before it can be claimed.",
        );
      agreementId = activeAgreementId;
      operatorSharePercent = Number(agreement.operatorSharePercent);
    }
    const bookingAgentId =
      typeof current.bookingAgentId === "string"
        ? current.bookingAgentId
        : current.requesterRole === "booking_agent" && typeof current.requesterId === "string"
          ? current.requesterId
          : null;
    if (!bookingAgentId || typeof current.hectares !== "number")
      throw new HttpsError(
        "failed-precondition",
        "This request is missing its booking agent or farm size.",
      );
    let settlementSnapshot: ReturnType<typeof createAssignmentPriceSnapshot>;
    try {
      settlementSnapshot = createAssignmentPriceSnapshot({
        equipmentId,
        bookingAgentId,
        ownerId: auth.uid,
        operatorId,
        agreementId,
        operatorSharePercent,
        pricePerHectareNgn: Number(equipment.pricePerHectareNgn),
        hectares: current.hectares,
      });
    } catch (error) {
      throw new HttpsError(
        "failed-precondition",
        error instanceof Error
          ? error.message
          : "Could not calculate the assigned equipment price.",
      );
    }
    requesterId = typeof current.requesterId === "string" ? current.requesterId : null;
    totalKobo = settlementSnapshot.totalKobo;
    tx.update(ref, {
      status: "claimed",
      claimedByOwnerId: auth.uid,
      equipmentId,
      equipmentName: equipment.name ?? null,
      equipmentLocation: equipment.location ?? null,
      equipmentLatitude,
      equipmentLongitude,
      assignedOperatorId: operatorId,
      assignedOperatorName: operatorName,
      ownerOperated: equipment.ownerOperated === true || !operatorId,
      assignmentAgreementId: agreementId,
      settlementSnapshot,
      claimedAt: FieldValue.serverTimestamp(),
      claimVersion: (current.claimVersion ?? 0) + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.update(feedRef, { status: "claimed", updatedAt: FieldValue.serverTimestamp() });
    await audit(tx, ref, auth.uid, "request.claimed");
  });
  await deliverUserNotification({
    userIds: [requesterId],
    title: "Your service request was claimed",
    body: `An equipment owner claimed the request. The final estimated price is NGN ${(totalKobo / 100).toLocaleString("en-NG")}.`,
    type: "service_request_claimed",
    requestId,
  });
  return { requestId, status: "claimed", ownerId: auth.uid, totalKobo };
});

export const assignEquipmentAndOperator = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner", "operations", "admin"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
  const proposedDate = text(data.proposedDate, "proposed date", 40)!;
  if (!isValidLocalScheduleDate(proposedDate))
    throw new HttpsError("invalid-argument", "Choose a valid proposed date and time.");
  const ref = db.collection("serviceRequests").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    const equipmentRef = db.doc(`equipment/${equipmentId}`);
    const equipmentSnap = await tx.get(equipmentRef);
    if (typeof current.equipmentId === "string" && current.equipmentId !== equipmentId)
      throw new HttpsError(
        "failed-precondition",
        "Use the equipment selected when you claimed this request.",
      );
    if (current.claimedByOwnerId !== auth.uid && roleOf(auth) === "asset_owner")
      throw new HttpsError("permission-denied", "Only the claiming owner can assign this request.");
    if (!equipmentSnap.exists || equipmentSnap.data()?.ownerId !== current.claimedByOwnerId)
      throw new HttpsError(
        "permission-denied",
        "The assigned equipment must belong to the owner who claimed this request.",
      );
    const assignedEquipment = equipmentSnap.data()!;
    if (
      assignedEquipment.availabilityStatus === "unavailable" ||
      assignedEquipment.status === "unavailable"
    )
      throw new HttpsError(
        "failed-precondition",
        "This equipment is unavailable and cannot be assigned.",
      );
    if (
      !Number.isFinite(Number(assignedEquipment.latitude)) ||
      !Number.isFinite(Number(assignedEquipment.longitude))
    )
      throw new HttpsError(
        "failed-precondition",
        "This equipment needs an IoT location before assignment.",
      );
    const operatorId =
      typeof assignedEquipment.operatorId === "string" ? assignedEquipment.operatorId : null;
    let assignedOperatorName: string | null =
      typeof assignedEquipment.operatorName === "string" ? assignedEquipment.operatorName : null;
    if (operatorId) {
      const operatorSnap = await tx.get(db.doc(`users/${operatorId}`));
      if (
        !operatorSnap.exists ||
        operatorSnap.data()?.role !== "operator" ||
        operatorSnap.data()?.verificationStatus !== "approved"
      )
        throw new HttpsError(
          "failed-precondition",
          "The equipment's linked operator is no longer approved.",
        );
      assignedOperatorName =
        typeof operatorSnap.data()?.fullName === "string"
          ? operatorSnap.data()?.fullName
          : assignedOperatorName;
    }
    let agreementId: string | null = null;
    let operatorSharePercent = 0;
    if (operatorId) {
      const activeAgreementId = assignedEquipment.activeAssignmentAgreementId;
      if (typeof activeAgreementId !== "string" || !activeAgreementId.trim()) {
        throw new HttpsError(
          "failed-precondition",
          "A signed equipment agreement is required before assigning this operator.",
        );
      }
      const agreementSnap = await tx.get(db.doc(`assignmentAgreements/${activeAgreementId}`));
      const agreement = agreementSnap.data();
      if (
        !agreementSnap.exists ||
        agreement?.status !== "locked" ||
        agreement?.locked !== true ||
        agreement?.equipmentId !== equipmentId ||
        agreement?.ownerId !== current.claimedByOwnerId ||
        agreement?.operatorId !== operatorId
      ) {
        throw new HttpsError(
          "failed-precondition",
          "The equipment needs a signed, current owner/operator agreement before assignment.",
        );
      }
      operatorSharePercent = Number(agreement.operatorSharePercent);
      agreementId = activeAgreementId;
    }
    if (!["claimed", "equipment_selected", "time_proposed"].includes(current.status))
      throw new HttpsError("failed-precondition", "Request is not ready for assignment.");
    const bookingAgentId =
      typeof current.bookingAgentId === "string"
        ? current.bookingAgentId
        : current.requesterRole === "booking_agent" && typeof current.requesterId === "string"
          ? current.requesterId
          : null;
    if (
      !bookingAgentId ||
      typeof current.hectares !== "number" ||
      typeof current.claimedByOwnerId !== "string"
    ) {
      throw new HttpsError(
        "failed-precondition",
        "This request is missing its booking agent, farm size, or claiming owner.",
      );
    }
    let settlementSnapshot: ReturnType<typeof createAssignmentPriceSnapshot>;
    if (current.settlementSnapshot) {
      try {
        settlementSnapshot = buildInvoiceRecord(
          requestId,
          current.settlementSnapshot,
        ).priceSnapshot;
      } catch (error) {
        throw new HttpsError(
          "failed-precondition",
          error instanceof Error ? error.message : "The claimed price details are invalid.",
        );
      }
      if (
        settlementSnapshot.equipmentId !== equipmentId ||
        settlementSnapshot.bookingAgentId !== bookingAgentId ||
        settlementSnapshot.ownerId !== current.claimedByOwnerId ||
        settlementSnapshot.operatorId !== (current.assignedOperatorId ?? null) ||
        settlementSnapshot.agreementId !== (current.assignmentAgreementId ?? null)
      )
        throw new HttpsError(
          "failed-precondition",
          "The claimed equipment and price details do not match.",
        );
    } else {
      try {
        settlementSnapshot = createAssignmentPriceSnapshot({
          equipmentId,
          bookingAgentId,
          ownerId: current.claimedByOwnerId,
          operatorId,
          agreementId,
          operatorSharePercent,
          pricePerHectareNgn: assignedEquipment.pricePerHectareNgn,
          hectares: current.hectares,
        });
      } catch (error) {
        throw new HttpsError(
          "failed-precondition",
          error instanceof Error
            ? error.message
            : "Could not calculate the assigned equipment price.",
        );
      }
    }
    tx.update(ref, {
      status: "operator_assigned",
      equipmentId,
      equipmentName: assignedEquipment.name ?? null,
      equipmentLocation: assignedEquipment.location ?? null,
      equipmentLatitude: Number(assignedEquipment.latitude),
      equipmentLongitude: Number(assignedEquipment.longitude),
      assignedOperatorId: operatorId,
      assignedOperatorName,
      ownerOperated: assignedEquipment.ownerOperated === true || !operatorId,
      assignmentAgreementId: agreementId,
      settlementSnapshot,
      proposedDate,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.operator_assigned", {
      equipmentId,
      operatorId: operatorId ?? null,
      agreementId,
      totalKobo: settlementSnapshot.totalKobo,
      proposedDate,
    });
    recipients = [current.requesterId, operatorId];
  });
  await deliverUserNotification({
    userIds: recipients,
    title: "Equipment assigned",
    body: "Equipment was assigned to the job. Review the schedule and location.",
    type: "service_request_assigned",
    requestId,
  });
  return { requestId, status: "operator_assigned" };
});

export const requestScheduleChange = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["operator"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const proposedDate = text(data.proposedDate, "proposed date", 40)!;
  const reason = text(data.reason, "reason", 1000)!;
  if (!isValidLocalScheduleDate(proposedDate))
    throw new HttpsError("invalid-argument", "Choose a valid proposed date and time.");
  const ref = db.collection("serviceRequests").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()!.assignedOperatorId !== auth.uid)
      throw new HttpsError("permission-denied", "You are not assigned to this request.");
    if (!["operator_assigned", "confirmed"].includes(String(snap.data()!.status)))
      throw new HttpsError(
        "failed-precondition",
        "A schedule change is not available for this request.",
      );
    tx.update(ref, {
      status: "operator_change_requested",
      proposedDate,
      operatorChangeReason: reason,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.schedule_change_requested", { proposedDate });
    const current = snap.data()!;
    recipients = [current.requesterId, current.claimedByOwnerId];
  });
  await deliverUserNotification({
    userIds: recipients,
    title: "Operator requested a schedule change",
    body: `A new proposed date was submitted: ${proposedDate}.`,
    type: "service_request_schedule_change",
    requestId,
  });
  return { requestId, status: "operator_change_requested" };
});

export const createAssignmentAgreement = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const equipmentId = text(data.equipmentId, "equipment ID", 128)!;
  const operatorId = text(data.operatorId, "operator ID", 128)!;
  const invitationId = text(data.invitationId, "invitation ID", 128, true);
  const share = Number(data.operatorSharePercent);
  if (!Number.isFinite(share) || share < 0 || share > 100)
    throw new HttpsError("invalid-argument", "Operator share must be between 0 and 100.");
  const [equipment, operator, invitation] = await Promise.all([
    db.doc(`equipment/${equipmentId}`).get(),
    db.doc(`users/${operatorId}`).get(),
    invitationId ? db.doc(`operatorInvitations/${invitationId}`).get() : Promise.resolve(null),
  ]);
  if (!equipment.exists || equipment.data()?.ownerId !== auth.uid)
    throw new HttpsError("permission-denied", "This equipment is not owned by your account.");
  const matchingAcceptedInvitation =
    Boolean(invitationId) &&
    Boolean(invitation?.exists) &&
    invitation?.data()?.status === "accepted" &&
    invitation?.data()?.ownerId === auth.uid &&
    invitation?.data()?.equipmentId === equipmentId &&
    invitation?.data()?.operatorId === operatorId;
  if (invitationId && !matchingAcceptedInvitation)
    throw new HttpsError(
      "failed-precondition",
      "This agreement must match an accepted invitation.",
    );
  const acceptedPrivateInvitation =
    matchingAcceptedInvitation &&
    invitation?.data()?.external === true &&
    equipment.data()?.operatorId === operatorId;
  const operatorProfile = operator.data();
  const inviteePendingReview =
    acceptedPrivateInvitation &&
    operatorProfile?.verificationStatus === "pending" &&
    operatorProfile?.onboardingStatus === "pending_review";
  if (
    !operator.exists ||
    operatorProfile?.role !== "operator" ||
    (operatorProfile?.verificationStatus !== "approved" && !inviteePendingReview)
  )
    throw new HttpsError(
      "failed-precondition",
      "Choose an approved operator or an accepted private invitee.",
    );
  if (invitationId) {
    const existing = await db
      .collection("assignmentAgreements")
      .where("invitationId", "==", invitationId)
      .limit(1)
      .get();
    if (!existing.empty) {
      const agreement = existing.docs[0];
      return {
        agreementId: agreement.id,
        status: agreement.data().status ?? "sent",
        documentPath: agreement.data().documentPath,
      };
    }
  }
  const ref = db.collection("assignmentAgreements").doc();
  const documentPath = `assignmentAgreements/${ref.id}/agreement.pdf`;
  await ref.create({
    agreementId: ref.id,
    equipmentId,
    ownerId: auth.uid,
    operatorId,
    ...(invitationId ? { invitationId } : {}),
    operatorSharePercent: share,
    status: "sent",
    locked: false,
    documentPath,
    storageBucket: storage.bucket().name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    schemaVersion: 1,
  });
  await deliverUserNotification({
    userIds: [operatorId],
    title: "New assignment agreement",
    body: "An asset owner created an agreement for your equipment assignment.",
    type: "assignment_agreement_created",
  });
  return { agreementId: ref.id, status: "sent", documentPath };
});

export const registerNotificationToken = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const token = text((request.data as Record<string, unknown>)?.token, "notification token", 4096)!;
  if (token.length < 20) throw new HttpsError("invalid-argument", "Notification token is invalid.");
  await db
    .doc(`users/${auth.uid}/notificationTokens/${encodeURIComponent(token).slice(0, 120)}`)
    .set(
      {
        token,
        platform:
          text((request.data as Record<string, unknown>)?.platform, "platform", 32, true) ?? "web",
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  return { registered: true };
});
export const markNotificationRead = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const id = text(
    (request.data as Record<string, unknown>)?.notificationId,
    "notification ID",
    160,
  )!;
  const ref = db.doc(`notifications/${id}`);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.userId !== auth.uid)
    throw new HttpsError("permission-denied", "You cannot update this notification.");
  await ref.update({ read: true, readAt: FieldValue.serverTimestamp() });
  return { notificationId: id, read: true };
});

export const generateAssignmentAgreementPdf = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  requireRole(auth, ["asset_owner", "operator", "operations", "admin"]);
  const agreementId = text(
    (request.data as Record<string, unknown>)?.agreementId,
    "agreement ID",
    128,
  )!;
  const ref = db.collection("assignmentAgreements").doc(agreementId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Agreement was not found.");
  const agreement = snap.data()!;
  if (
    ![agreement.ownerId, agreement.operatorId].includes(auth.uid) &&
    !["operations", "admin"].includes(String(roleOf(auth)))
  )
    throw new HttpsError("permission-denied", "You are not a party to this agreement.");
  const document = new PDFDocument({ size: "A4", margin: 56 });
  const chunks: Buffer[] = [];
  document.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });
  document.fontSize(20).fillColor("#173c2b").text("SolarShareX equipment assignment agreement");
  document.moveDown().fontSize(11).fillColor("#1f2f25").text(`Agreement ID: ${agreementId}`);
  document.moveDown().text(`Equipment: ${String(agreement.equipmentId)}`);
  document.text(`Owner: ${String(agreement.ownerId)}`);
  document.text(`Operator: ${String(agreement.operatorId)}`);
  document.text(
    `Operator share: ${String(agreement.operatorSharePercent)}% of the verified job settlement pool`,
  );
  document
    .moveDown()
    .text(
      "This agreement governs the equipment assignment and remains immutable once both parties sign in SolarShareX.",
    );
  document.moveDown().text(`Status: ${String(agreement.status)}`);
  document.text(`Owner signed: ${agreement.ownerSignedAt ? "Yes" : "Pending"}`);
  document.text(`Operator signed: ${agreement.operatorSignedAt ? "Yes" : "Pending"}`);
  document.end();
  const pdf = await finished;
  const path = `assignmentAgreements/${agreementId}/agreement.pdf`;
  await storage
    .bucket()
    .file(path)
    .save(pdf, {
      contentType: "application/pdf",
      resumable: false,
      metadata: { cacheControl: "private, max-age=0", metadata: { agreementId } },
    });
  await ref.update({
    documentPath: path,
    documentGeneratedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { agreementId, documentPath: path, bytes: pdf.length };
});

export const notifyOwnersOfBroadcast = onDocumentWritten(
  { region: "us-central1", document: "serviceRequests/{requestId}" },
  async (event) => {
    const change = event.data;
    if (!change) return;
    const requestId = event.params.requestId;
    const wasBroadcast = change.before.exists && change.before.data()?.status === "broadcast";
    const isBroadcast = change.after.exists && change.after.data()?.status === "broadcast";
    if (wasBroadcast && !isBroadcast) {
      const feeds = await db
        .collection("ownerRequestFeeds")
        .where("requestId", "==", requestId)
        .get();
      const batches: FirebaseFirestore.WriteBatch[] = [];
      let batch = db.batch();
      let writes = 0;
      const claimedByOwnerId =
        change.after.exists && change.after.data()?.status === "claimed"
          ? change.after.data()?.claimedByOwnerId
          : null;
      for (const feed of feeds.docs) {
        if (feed.data().status === "claimed" && feed.data().ownerId === claimedByOwnerId) continue;
        batch.update(feed.ref, { status: "closed", updatedAt: FieldValue.serverTimestamp() });
        writes += 1;
        if (writes === 400) {
          batches.push(batch);
          batch = db.batch();
          writes = 0;
        }
      }
      if (writes) batches.push(batch);
      await Promise.all(batches.map((item) => item.commit()));
      return;
    }
    if (!change.after.exists || isBroadcast !== true || wasBroadcast) return;
    const snapshot = change.after;
    const requestData = snapshot.data();
    if (!requestData) return;
    const latitude = Number(requestData.latitude);
    const longitude = Number(requestData.longitude);
    const owners = await db.collection("users").where("role", "==", "asset_owner").get();
    const eligibleOwnerIds: string[] = [];

    for (const owner of owners.docs) {
      const [equipment, preferences] = await Promise.all([
        db.collection("equipment").where("ownerId", "==", owner.id).get(),
        db.doc(`users/${owner.id}/preferences/workspace`).get(),
      ]);
      const eligibleEquipmentIds = getEligibleEquipmentIdsForOwner(
        {
          serviceType: String(requestData.serviceType ?? ""),
          hectares: Number(requestData.hectares),
          latitude,
          longitude,
        },
        owner.id,
        equipment.docs.map((item) => {
          const data = item.data();
          return {
            id: item.id,
            ownerId: owner.id,
            type: typeof data.type === "string" ? data.type : undefined,
            availabilityStatus:
              typeof data.availabilityStatus === "string" ? data.availabilityStatus : undefined,
            status: typeof data.status === "string" ? data.status : undefined,
            iotConnected: data.iotConnected === true,
            latitude: data.latitude,
            longitude: data.longitude,
            pricePerHectareNgn: data.pricePerHectareNgn,
          };
        }),
        preferences.data()?.available !== false,
      );
      if (!eligibleEquipmentIds.length) continue;
      eligibleOwnerIds.push(owner.id);
      await db.doc(`ownerRequestFeeds/${requestId}_${owner.id}`).set(
        {
          ownerId: owner.id,
          requestId,
          status: "open",
          serviceType: requestData.serviceType ?? null,
          location: requestData.location ?? null,
          requestedDate: requestData.requestedDate ?? null,
          hectares: requestData.hectares ?? null,
          latitude,
          longitude,
          eligibleEquipmentIds,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    await deliverUserNotification({
      userIds: eligibleOwnerIds,
      title: `${String(requestData.serviceType ?? "Service")} request nearby`,
      body: `A new request is available to claim in ${String(requestData.location ?? "your area")}.`,
      type: "service_request_broadcast",
      requestId: snapshot.id,
      idempotencyKey: `service-request-broadcast:${event.id}`,
      data: { link: `/owner/requests/${snapshot.id}` },
    });
  },
);

export const signAssignmentAgreement = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const role = roleOf(auth);
  if (!role || !["asset_owner", "operator"].includes(role))
    throw new HttpsError("permission-denied", "This account cannot sign agreements.");
  if (role === "asset_owner") requireRole(auth, ["asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const agreementId = text(data.agreementId, "agreement ID", 128)!;
  const ref = db.collection("assignmentAgreements").doc(agreementId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Agreement was not found.");
    const current = snap.data()!;
    if (current.locked || current.status === "locked")
      throw new HttpsError("failed-precondition", "This agreement is locked.");
    const share = Number(current.operatorSharePercent);
    if (!Number.isFinite(share) || share < 0 || share > 100)
      throw new HttpsError("failed-precondition", "The agreement share is invalid.");
    const isOwner = current.ownerId === auth.uid;
    const isOperator = current.operatorId === auth.uid;
    if (!isOwner && !isOperator)
      throw new HttpsError("permission-denied", "You are not a party to this agreement.");
    if (isOperator && auth.token.verificationStatus !== "approved") {
      if (typeof current.invitationId !== "string")
        throw new HttpsError(
          "failed-precondition",
          "Your account must be approved before signing.",
        );
      const [invitation, operatorProfile] = await Promise.all([
        tx.get(db.doc(`operatorInvitations/${current.invitationId}`)),
        tx.get(db.doc(`users/${auth.uid}`)),
      ]);
      if (
        invitation.data()?.external !== true ||
        invitation.data()?.status !== "accepted" ||
        invitation.data()?.operatorId !== auth.uid ||
        invitation.data()?.ownerId !== current.ownerId ||
        operatorProfile.data()?.verificationStatus !== "pending" ||
        operatorProfile.data()?.onboardingStatus !== "pending_review"
      )
        throw new HttpsError("failed-precondition", "This private invitation is no longer active.");
    }
    const update: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (isOwner) update.ownerSignedAt = FieldValue.serverTimestamp();
    else update.operatorSignedAt = FieldValue.serverTimestamp();
    const ownerSigned = Boolean(current.ownerSignedAt) || isOwner;
    const operatorSigned = Boolean(current.operatorSignedAt) || isOperator;
    if (ownerSigned && operatorSigned) {
      update.status = "locked";
      update.locked = true;
      update.lockedAt = FieldValue.serverTimestamp();
      if (typeof current.equipmentId !== "string") {
        throw new HttpsError("failed-precondition", "This agreement is not linked to equipment.");
      }
      tx.update(db.doc(`equipment/${current.equipmentId}`), {
        activeAssignmentAgreementId: agreementId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      update.status = isOwner ? "owner_signed" : "operator_signed";
    }
    tx.update(ref, update);
    await audit(
      tx,
      ref,
      auth.uid,
      isOwner ? "agreement.owner_signed" : "agreement.operator_signed",
      { locked: ownerSigned && operatorSigned },
    );
  });
  return { agreementId, status: "signed" };
});

export const advanceServiceRequestProgress = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const actorRole = requireRole(auth, ["operator", "asset_owner"]);
  const data = request.data as Record<string, unknown>;
  const requestId = text(data.requestId, "request ID", 128)!;
  const nextStatus = text(data.status, "job status", 32)!;
  if (nextStatus !== "en_route" && nextStatus !== "in_progress")
    throw new HttpsError("invalid-argument", "Choose the next job progress status.");
  const ref = db.doc(`serviceRequests/${requestId}`);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    if (
      !canAdvanceServiceRequestProgress(
        {
          status: String(current.status ?? ""),
          claimedByOwnerId: String(current.claimedByOwnerId ?? ""),
          assignedOperatorId:
            typeof current.assignedOperatorId === "string" ? current.assignedOperatorId : null,
          ownerOperated: current.ownerOperated === true,
        },
        auth.uid,
        actorRole,
        nextStatus,
      )
    )
      throw new HttpsError(
        "failed-precondition",
        "Only the assigned worker can advance the job through its next progress step.",
      );
    tx.update(ref, {
      status: nextStatus,
      progressUpdatedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, `request.${nextStatus}`);
    recipients = [current.requesterId, current.claimedByOwnerId, current.assignedOperatorId];
  });
  await deliverUserNotification({
    userIds: recipients.filter((id) => id !== auth.uid),
    title: nextStatus === "en_route" ? "Worker is on the way" : "Work has started",
    body:
      nextStatus === "en_route"
        ? "The assigned worker is travelling to the farm."
        : "The assigned worker has started the service.",
    type: `service_request_${nextStatus}`,
    requestId,
  });
  return { requestId, status: nextStatus };
});

export const completeServiceRequest = onCall({ region: "us-central1" }, async (request) => {
  const auth = requireAuth(request.auth);
  const actorRole = requireRole(auth, ["operator", "asset_owner"]);
  const requestId = text((request.data as Record<string, unknown>)?.requestId, "request ID", 128)!;
  const ref = db.collection("serviceRequests").doc(requestId);
  let recipients: Array<string | null | undefined> = [];
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Request was not found.");
    const current = snap.data()!;
    if (current.status !== "in_progress")
      throw new HttpsError(
        "failed-precondition",
        "Request cannot be completed from its current state.",
      );
    if (
      !canCompleteServiceRequest(
        {
          status: String(current.status),
          claimedByOwnerId: String(current.claimedByOwnerId ?? ""),
          assignedOperatorId:
            typeof current.assignedOperatorId === "string" ? current.assignedOperatorId : null,
          ownerOperated: current.ownerOperated === true,
        },
        auth.uid,
        actorRole,
      )
    ) {
      throw new HttpsError(
        "permission-denied",
        "Only the assigned operator or the claiming owner on owner-operated equipment can complete this job.",
      );
    }
    tx.update(ref, {
      status: "completed",
      completedBy: auth.uid,
      completedByRole: actorRole,
      completedAt: FieldValue.serverTimestamp(),
      settlementSnapshot: current.settlementSnapshot ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await audit(tx, ref, auth.uid, "request.completed");
    recipients = [current.requesterId, current.claimedByOwnerId];
  });
  await deliverUserNotification({
    userIds: recipients,
    title: "Service work completed",
    body: "The assigned operator or claiming owner marked the service job as completed.",
    type: "service_request_completed",
    requestId,
  });
  return { requestId, status: "completed" };
});
