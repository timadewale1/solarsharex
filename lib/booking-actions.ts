import { httpsCallable } from "firebase/functions";
import { getFirebaseFunctions } from "@/lib/firebase/client";
import { ref, getDownloadURL } from "firebase/storage";
import { getFirebaseStorage } from "@/lib/firebase/client";

export async function createFarmerProfile(input: {
  name: string;
  phone: string;
  community: string;
  farmLocation: string;
  farmSize?: string;
  notes?: string;
  latitude?: string;
  longitude?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "createFarmerProfile");
  return (await fn(input)).data as { farmerId: string };
}
export async function createServiceRequest(input: Record<string, unknown>) {
  const fn = httpsCallable(getFirebaseFunctions(), "createServiceRequest");
  return (await fn(input)).data as { requestId: string; status: string };
}
export async function getServicePriceQuote(input: {
  serviceType: string;
  hectares: number;
  latitude: number;
  longitude: number;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "getServicePriceQuote");
  return (await fn(input)).data as {
    quoteId: string;
    equipmentCount: number;
    minimumTotalKobo: number;
    maximumTotalKobo: number;
    expiresAtMs: number;
  };
}
export async function broadcastServiceRequest(requestId: string, priceQuoteId?: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "broadcastServiceRequest");
  return (await fn({ requestId, priceQuoteId })).data as { requestId: string; status: string };
}
export async function cancelServiceRequest(requestId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "cancelServiceRequest");
  return (await fn({ requestId })).data as { requestId: string; status: string };
}
export async function claimServiceRequest(requestId: string, equipmentId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "claimServiceRequest");
  return (await fn({ requestId, equipmentId })).data as {
    requestId: string;
    status: string;
    ownerId: string;
    totalKobo: number;
  };
}
export async function assignEquipmentAndOperator(input: {
  requestId: string;
  equipmentId: string;
  proposedDate: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "assignEquipmentAndOperator");
  return (await fn(input)).data as { requestId: string; status: string };
}
export async function requestScheduleChange(input: {
  requestId: string;
  proposedDate: string;
  reason: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "requestScheduleChange");
  return (await fn(input)).data as { requestId: string; status: string };
}
export async function completeServiceRequest(requestId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "completeServiceRequest");
  return (await fn({ requestId })).data as { requestId: string; status: string };
}
export async function advanceServiceRequestProgress(
  requestId: string,
  status: "en_route" | "in_progress",
) {
  const fn = httpsCallable(getFirebaseFunctions(), "advanceServiceRequestProgress");
  return (await fn({ requestId, status })).data as { requestId: string; status: string };
}
export async function confirmServiceRequestSchedule(input: {
  requestId: string;
  confirmedDate: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "confirmServiceRequestSchedule");
  return (await fn(input)).data as { requestId: string; status: string };
}
export async function sendRequestMessage(requestId: string, body: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "sendRequestMessage");
  return (await fn({ requestId, body })).data as { requestId: string; messageId: string };
}
export async function sendPlatformMessage(input: {
  scope: "user" | "role" | "all";
  title: string;
  body: string;
  userId?: string;
  role?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "sendPlatformMessage");
  return (await fn(input)).data as { sentCount: number; scope: string };
}
export async function broadcastOrder(orderId: string, priceQuoteIds: Record<string, string>) {
  const fn = httpsCallable(getFirebaseFunctions(), "broadcastOrder");
  return (await fn({ orderId, priceQuoteIds })).data as { orderId: string; status: string };
}
export async function cancelOrder(orderId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "cancelOrder");
  return (await fn({ orderId })).data as { orderId: string; status: string };
}
export async function verifyServiceRequest(requestId: string, exceptionReason?: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "verifyServiceRequest");
  return (await fn({ requestId, exceptionReason })).data as {
    requestId: string;
    status: string;
    paymentId?: string;
  };
}
export async function initializeInvoicePayment(paymentId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "initializeInvoicePayment");
  return (await fn({ paymentId })).data as {
    authorizationUrl: string;
    accessCode: string;
    reference: string;
  };
}
export async function getPayoutBanks() {
  const fn = httpsCallable(getFirebaseFunctions(), "getPayoutBanks");
  return (await fn()).data as Array<{ name: string; code: string }>;
}
export async function savePayoutAccount(input: { bankCode: string; accountNumber: string }) {
  const fn = httpsCallable(getFirebaseFunctions(), "savePayoutAccount");
  return (await fn(input)).data as {
    userId: string;
    accountName: string;
    accountNumberLast4: string;
    bankCode: string;
    bankName: string;
  };
}
export async function requestWalletWithdrawal(amountKobo: number) {
  const fn = httpsCallable(getFirebaseFunctions(), "requestWalletWithdrawal");
  return (await fn({ amountKobo })).data as { payoutId: string; status: string };
}
export async function createBookingOrder(requestIds: string[]) {
  const fn = httpsCallable(getFirebaseFunctions(), "createBookingOrder");
  return (await fn({ requestIds })).data as { orderId: string; status: string };
}
export async function getNearbyOperators(equipmentId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "getNearbyOperators");
  return (await fn({ equipmentId })).data as Array<{
    id: string;
    fullName: string;
    location: string;
    experience?: string;
    services?: string | string[];
  }>;
}
export async function getOperatorPublicProfile(operatorId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "getOperatorPublicProfile");
  return (await fn({ operatorId })).data as {
    id: string;
    fullName: string;
    location: string;
    experience?: string;
    services?: string | string[];
    verificationStatus?: string;
  };
}
export async function saveWorkspaceSettings(input: {
  notifications: boolean;
  available?: boolean;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "saveWorkspaceSettings");
  return (await fn(input)).data as { saved: boolean };
}
export async function submitOnboarding(input: {
  role: "asset_owner" | "operator" | "booking_agent";
  fullName: string;
  phone: string;
  address: string;
  latitude?: number;
  longitude?: number;
  governmentIdType: string;
  governmentIdNumber: string;
  governmentIdUrl?: string;
  profileImageUrl?: string;
  proofOfAddressUrl?: string;
  experience?: string;
  notifications?: boolean;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "submitOnboarding");
  return (await fn(input)).data as { status: "pending_review" };
}
export async function updateWorkspaceProfile(input: {
  fullName: string;
  phone: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  experience?: string;
  profileImageUrl?: string;
  proofOfAddressUrl?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "updateWorkspaceProfile");
  return (await fn(input)).data as { status: "updated" };
}
export async function reviewOnboarding(
  userId: string,
  decision: "approved" | "rejected",
  fieldReasons: Record<string, string> = {},
) {
  const fn = httpsCallable(getFirebaseFunctions(), "reviewOnboarding");
  return (await fn({ userId, decision, fieldReasons })).data as { userId: string; status: string };
}
export async function createEquipment(input: Record<string, unknown>) {
  const fn = httpsCallable(getFirebaseFunctions(), "createEquipment");
  return (await fn(input)).data as { equipmentId: string };
}
export async function updateEquipmentPrice(input: {
  equipmentId: string;
  pricePerHectareNgn: number;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "updateEquipmentPrice");
  return (await fn(input)).data as {
    equipmentId: string;
    pricePerHectareNgn: number;
  };
}
export async function refreshBaanoolEquipmentTelemetry(
  equipmentId: string,
  iotTelemetry: Record<string, unknown>,
) {
  const fn = httpsCallable(getFirebaseFunctions(), "refreshBaanoolEquipmentTelemetry");
  return (await fn({ equipmentId, iotTelemetry })).data as {
    equipmentId: string;
    refreshed: boolean;
  };
}
export async function updateEquipmentAvailability(
  equipmentId: string,
  availabilityStatus: "available" | "unavailable",
) {
  const fn = httpsCallable(getFirebaseFunctions(), "updateEquipmentAvailability");
  return (await fn({ equipmentId, availabilityStatus })).data as {
    equipmentId: string;
    availabilityStatus: string;
  };
}
export async function registerNotificationToken(token: string, platform = "web") {
  const fn = httpsCallable(getFirebaseFunctions(), "registerNotificationToken");
  return (await fn({ token, platform })).data as { registered: boolean };
}
export async function markNotificationRead(notificationId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "markNotificationRead");
  return (await fn({ notificationId })).data as { notificationId: string; read: boolean };
}
export async function inviteOperator(input: { operatorId: string; equipmentId: string }) {
  const fn = httpsCallable(getFirebaseFunctions(), "inviteOperator");
  return (await fn(input)).data as { invitationId: string; status: string };
}
export async function createExternalOperatorInvitation(input: {
  equipmentId: string;
  equipmentName: string;
  location?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "createExternalOperatorInvitation");
  return (await fn(input)).data as {
    invitationId: string;
    status: string;
    inviteUrl: string;
  };
}
export async function respondToOperatorInvitation(
  invitationId: string,
  decision: "accepted" | "declined",
) {
  const fn = httpsCallable(getFirebaseFunctions(), "respondToOperatorInvitation");
  return (await fn({ invitationId, decision })).data as { invitationId: string; status: string };
}
export async function sendOperatorInvitationMessage(invitationId: string, body: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "sendOperatorInvitationMessage");
  return (await fn({ invitationId, body })).data as {
    invitationId: string;
    messageId: string;
  };
}
export async function updateServiceRequest(input: {
  requestId: string;
  location: string;
  requestedDate: string;
  notes?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "updateServiceRequest");
  return (await fn(input)).data as { requestId: string; status: string };
}
export async function updateBookingOrder(input: {
  orderId: string;
  dispatchDate: string;
  notes?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "updateBookingOrder");
  return (await fn(input)).data as { orderId: string; status: string };
}
export async function createAssignmentAgreement(input: {
  equipmentId: string;
  operatorId: string;
  operatorSharePercent: number;
  invitationId?: string;
}) {
  const fn = httpsCallable(getFirebaseFunctions(), "createAssignmentAgreement");
  return (await fn(input)).data as { agreementId: string; status: string };
}
export async function generateAssignmentAgreementPdf(agreementId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "generateAssignmentAgreementPdf");
  const result = (await fn({ agreementId })).data as { agreementId: string; documentPath: string };
  return { ...result, downloadUrl: await getAgreementDownloadUrl(result.documentPath) };
}
export async function getAgreementDownloadUrl(documentPath: string) {
  return getDownloadURL(ref(getFirebaseStorage(), documentPath));
}
export async function signAssignmentAgreement(agreementId: string) {
  const fn = httpsCallable(getFirebaseFunctions(), "signAssignmentAgreement");
  return (await fn({ agreementId })).data as { agreementId: string; status: string };
}
