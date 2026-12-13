import { calculateJobQuote, calculateSettlement } from "./calculations";

export interface AssignmentPriceSnapshot {
  equipmentId: string;
  bookingAgentId: string;
  ownerId: string;
  operatorId: string | null;
  agreementId: string | null;
  operatorSharePercent: number;
  ratePerHectareNgn: number;
  hectares: number;
  baseKobo: number;
  bookingAgentFeeKobo: number;
  platformFeeKobo: number;
  transportKobo: number;
  totalKobo: number;
}

export function isValidLocalScheduleDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day >= 1 && day <= daysInMonth;
}

export function matchesCurrentScheduleProposal(
  proposedDate: unknown,
  confirmedDate: unknown,
): boolean {
  return (
    isValidLocalScheduleDate(proposedDate) &&
    isValidLocalScheduleDate(confirmedDate) &&
    proposedDate === confirmedDate
  );
}

export function createAssignmentPriceSnapshot(input: {
  equipmentId: string;
  bookingAgentId: string;
  ownerId: string;
  operatorId: string | null;
  agreementId: string | null;
  operatorSharePercent: number;
  pricePerHectareNgn: number;
  hectares: number;
}): AssignmentPriceSnapshot {
  if (!input.equipmentId.trim() || !input.bookingAgentId.trim() || !input.ownerId.trim()) {
    throw new Error("Assignment participants and equipment are required.");
  }
  if (input.operatorId && !input.agreementId) {
    throw new Error("A locked operator agreement is required for this assignment.");
  }
  if (!input.operatorId && (input.agreementId || input.operatorSharePercent !== 0)) {
    throw new Error("Owner-operated equipment cannot use an operator agreement or share.");
  }
  const quote = calculateJobQuote(input.pricePerHectareNgn, input.hectares);
  calculateSettlement({
    baseKobo: quote.baseKobo,
    bookingAgentId: input.bookingAgentId,
    ownerId: input.ownerId,
    operatorId: input.operatorId,
    operatorSharePercent: input.operatorSharePercent,
  });
  return {
    equipmentId: input.equipmentId,
    bookingAgentId: input.bookingAgentId,
    ownerId: input.ownerId,
    operatorId: input.operatorId,
    agreementId: input.agreementId,
    operatorSharePercent: input.operatorSharePercent,
    ...quote,
  };
}

export function buildInvoiceRecord(requestId: string, value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("The request has no valid assignment price snapshot.");
  }
  const snapshot = value as Partial<AssignmentPriceSnapshot>;
  const requiredIds = [snapshot.equipmentId, snapshot.bookingAgentId, snapshot.ownerId];
  if (
    requiredIds.some((id) => typeof id !== "string" || !id.trim()) ||
    (snapshot.operatorId !== null && typeof snapshot.operatorId !== "string") ||
    (snapshot.agreementId !== null && typeof snapshot.agreementId !== "string") ||
    typeof snapshot.ratePerHectareNgn !== "number" ||
    typeof snapshot.hectares !== "number" ||
    !Number.isSafeInteger(snapshot.baseKobo) ||
    !Number.isSafeInteger(snapshot.bookingAgentFeeKobo) ||
    !Number.isSafeInteger(snapshot.platformFeeKobo) ||
    !Number.isSafeInteger(snapshot.transportKobo) ||
    !Number.isSafeInteger(snapshot.totalKobo) ||
    typeof snapshot.operatorSharePercent !== "number"
  ) {
    throw new Error("The request has no valid assignment price snapshot.");
  }

  const assignment = snapshot as AssignmentPriceSnapshot;
  const expectedQuote = calculateJobQuote(assignment.ratePerHectareNgn, assignment.hectares);
  if (
    expectedQuote.baseKobo !== assignment.baseKobo ||
    expectedQuote.bookingAgentFeeKobo !== assignment.bookingAgentFeeKobo ||
    expectedQuote.platformFeeKobo !== assignment.platformFeeKobo ||
    expectedQuote.transportKobo !== assignment.transportKobo ||
    expectedQuote.totalKobo !== assignment.totalKobo
  ) {
    throw new Error("The request's assignment price snapshot is inconsistent.");
  }
  const settlement = calculateSettlement({
    baseKobo: assignment.baseKobo,
    bookingAgentId: assignment.bookingAgentId,
    ownerId: assignment.ownerId,
    operatorId: assignment.operatorId,
    operatorSharePercent: assignment.operatorSharePercent,
  });
  if (
    assignment.totalKobo !==
    assignment.baseKobo +
      assignment.bookingAgentFeeKobo +
      assignment.platformFeeKobo +
      assignment.transportKobo
  ) {
    throw new Error("The request's assignment price snapshot is inconsistent.");
  }

  return {
    paymentId: requestId,
    requestId,
    bookingAgentId: assignment.bookingAgentId,
    ownerId: assignment.ownerId,
    operatorId: assignment.operatorId,
    equipmentId: assignment.equipmentId,
    agreementId: assignment.agreementId,
    amountKobo: assignment.totalKobo,
    currency: "NGN" as const,
    status: "pending" as const,
    priceSnapshot: assignment,
    settlement,
  };
}

export function canCompleteServiceRequest(
  request: {
    status: string;
    claimedByOwnerId: string;
    assignedOperatorId: string | null;
    ownerOperated: boolean;
  },
  actorId: string,
  actorRole: string,
): boolean {
  if (request.status !== "in_progress") return false;
  if (actorRole === "operator") return request.assignedOperatorId === actorId;
  return (
    actorRole === "asset_owner" &&
    request.ownerOperated === true &&
    request.assignedOperatorId === null &&
    request.claimedByOwnerId === actorId
  );
}

export function canAdvanceServiceRequestProgress(
  request: {
    status: string;
    claimedByOwnerId: string;
    assignedOperatorId: string | null;
    ownerOperated: boolean;
  },
  actorId: string,
  actorRole: string,
  nextStatus: string,
): boolean {
  const validTransition =
    (request.status === "confirmed" && nextStatus === "en_route") ||
    (request.status === "en_route" && nextStatus === "in_progress");
  if (!validTransition) return false;
  if (actorRole === "operator") return request.assignedOperatorId === actorId;
  return (
    actorRole === "asset_owner" &&
    request.ownerOperated === true &&
    request.assignedOperatorId === null &&
    request.claimedByOwnerId === actorId
  );
}

export function getVerificationAuditData(
  verifierRole: string,
  reason?: string,
): { verifierRole: string; isException: boolean; reason: string | null } {
  if (verifierRole === "booking_agent") {
    return { verifierRole, isException: false, reason: null };
  }
  if (!["operations", "admin"].includes(verifierRole)) {
    throw new Error("This role cannot verify completed work.");
  }
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw new Error("An exception reason is required for operations verification.");
  }
  return { verifierRole, isException: true, reason: trimmedReason.slice(0, 1000) };
}
