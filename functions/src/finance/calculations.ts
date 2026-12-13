const MIN_RATE_NGN = 4_000;
const MAX_RATE_NGN = 9_000;
const TRANSPORT_KOBO = 300_000;
const BOOKING_AGENT_PERCENT = 5;
const PLATFORM_PERCENT = 10;

export interface JobQuote {
  ratePerHectareNgn: number;
  hectares: number;
  baseKobo: number;
  bookingAgentFeeKobo: number;
  platformFeeKobo: number;
  transportKobo: number;
  totalKobo: number;
}

export interface SettlementInput {
  baseKobo: number;
  bookingAgentId: string;
  ownerId: string;
  operatorId: string | null;
  operatorSharePercent: number;
}

export interface WalletCredit {
  userId: string;
  amountKobo: number;
  type: "booking_agent_commission" | "owner_service_share" | "operator_service_share" | "transport";
}

export interface SettlementBreakdown {
  bookingAgentKobo: number;
  platformKobo: number;
  ownerKobo: number;
  operatorKobo: number;
  transportKobo: number;
  transportRecipientId: string;
  totalKobo: number;
  walletCredits: WalletCredit[];
}

export function validateEquipmentRateNgn(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < MIN_RATE_NGN ||
    value > MAX_RATE_NGN
  ) {
    throw new Error("Equipment rate must be a whole NGN amount from 4000 to 9000.");
  }

  return value;
}

export function calculateJobQuote(ratePerHectareNgn: number, hectares: number): JobQuote {
  const rate = validateEquipmentRateNgn(ratePerHectareNgn);
  if (!Number.isFinite(hectares) || hectares <= 0 || !Number.isInteger(hectares * 4)) {
    throw new Error("Farm area must be a positive quarter-hectare increment.");
  }

  const baseKobo = rate * 100 * hectares;
  if (!Number.isSafeInteger(baseKobo)) {
    throw new Error("Quoted amount exceeds the supported range.");
  }

  const bookingAgentFeeKobo = Math.round((baseKobo * BOOKING_AGENT_PERCENT) / 100);
  const platformFeeKobo = Math.round((baseKobo * PLATFORM_PERCENT) / 100);
  const totalKobo = baseKobo + bookingAgentFeeKobo + platformFeeKobo + TRANSPORT_KOBO;
  if (!Number.isSafeInteger(totalKobo)) {
    throw new Error("Quoted amount exceeds the supported range.");
  }

  return {
    ratePerHectareNgn: rate,
    hectares,
    baseKobo,
    bookingAgentFeeKobo,
    platformFeeKobo,
    transportKobo: TRANSPORT_KOBO,
    totalKobo,
  };
}

export function calculateSettlement(input: SettlementInput): SettlementBreakdown {
  const { baseKobo, bookingAgentId, ownerId, operatorId, operatorSharePercent } = input;

  if (!Number.isSafeInteger(baseKobo) || baseKobo < 0) {
    throw new Error("Settlement base must be a non-negative integer kobo amount.");
  }
  if (!bookingAgentId.trim() || !ownerId.trim()) {
    throw new Error("Settlement participants must have valid user IDs.");
  }
  if (
    !Number.isFinite(operatorSharePercent) ||
    operatorSharePercent < 0 ||
    operatorSharePercent > 100
  ) {
    throw new Error("Operator share must be between 0 and 100 percent.");
  }
  if (!operatorId && operatorSharePercent !== 0) {
    throw new Error("Owner-operated equipment cannot have an operator share.");
  }

  const bookingAgentKobo = Math.round((baseKobo * BOOKING_AGENT_PERCENT) / 100);
  const platformKobo = Math.round((baseKobo * PLATFORM_PERCENT) / 100);
  const operatorKobo = operatorId ? Math.round((baseKobo * operatorSharePercent) / 100) : 0;
  const ownerKobo = baseKobo - operatorKobo;
  const transportRecipientId = operatorId || ownerId;
  const walletCredits: WalletCredit[] = [];

  if (bookingAgentKobo > 0) {
    walletCredits.push({
      userId: bookingAgentId,
      amountKobo: bookingAgentKobo,
      type: "booking_agent_commission",
    });
  }
  if (ownerKobo > 0) {
    walletCredits.push({
      userId: ownerId,
      amountKobo: ownerKobo,
      type: "owner_service_share",
    });
  }
  if (operatorId && operatorKobo > 0) {
    walletCredits.push({
      userId: operatorId,
      amountKobo: operatorKobo,
      type: "operator_service_share",
    });
  }
  walletCredits.push({
    userId: transportRecipientId,
    amountKobo: TRANSPORT_KOBO,
    type: "transport",
  });

  return {
    bookingAgentKobo,
    platformKobo,
    ownerKobo,
    operatorKobo,
    transportKobo: TRANSPORT_KOBO,
    transportRecipientId,
    totalKobo: baseKobo + bookingAgentKobo + platformKobo + TRANSPORT_KOBO,
    walletCredits,
  };
}
