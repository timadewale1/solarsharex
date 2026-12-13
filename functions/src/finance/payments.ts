import { createHash } from "node:crypto";
import type { WalletCredit } from "./calculations";
import type { PaystackTransaction } from "./paystack";

export interface InvoicePaymentIdentity {
  paymentId: string;
  paymentReference: string;
  paymentReferences?: string[];
  amountKobo: number;
  currency: string;
}

export class PaymentVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentVerificationError";
  }
}

export function createPaymentReference(paymentId: string, attempt = 0): string {
  if (!Number.isSafeInteger(attempt) || attempt < 0) {
    throw new PaymentVerificationError("Payment attempt is invalid.");
  }
  const digest = createHash("sha256").update(`${paymentId}:${attempt}`).digest("hex").slice(0, 48);
  return `SSX_${digest}`;
}

export function canApplyVerifiedPayment(status: string): boolean {
  return status === "pending" || status === "processing" || status === "failed";
}

export function getPaymentIdFromVerifiedTransaction(transaction: PaystackTransaction): string {
  const metadata =
    typeof transaction.metadata === "string"
      ? parseTransactionMetadata(transaction.metadata)
      : transaction.metadata;
  const paymentId = metadata?.paymentId;
  const attemptValue = metadata?.paymentAttempt;
  const attempt = attemptValue === undefined ? 0 : Number(attemptValue);
  if (
    typeof paymentId !== "string" ||
    !paymentId.trim() ||
    !Number.isSafeInteger(attempt) ||
    attempt < 0 ||
    createPaymentReference(paymentId, attempt) !== transaction.reference
  ) {
    throw new PaymentVerificationError("Payment is not linked to this invoice.");
  }
  return paymentId;
}

export function validatePaymentSettlement(
  value: unknown,
  expectedTotalKobo: number,
): {
  totalKobo: number;
  platformKobo: number;
  walletCredits: WalletCredit[];
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PaymentVerificationError("Payment settlement is missing.");
  }
  const settlement = value as Record<string, unknown>;
  if (
    !Number.isSafeInteger(settlement.totalKobo) ||
    !Number.isSafeInteger(settlement.platformKobo) ||
    !Array.isArray(settlement.walletCredits)
  ) {
    throw new PaymentVerificationError("Payment settlement is invalid.");
  }
  const walletCredits = settlement.walletCredits.map((credit): WalletCredit => {
    if (!credit || typeof credit !== "object" || Array.isArray(credit)) {
      throw new PaymentVerificationError("Payment wallet credit is invalid.");
    }
    const item = credit as Record<string, unknown>;
    const allowedTypes: WalletCredit["type"][] = [
      "booking_agent_commission",
      "owner_service_share",
      "operator_service_share",
      "transport",
    ];
    if (
      typeof item.userId !== "string" ||
      !item.userId.trim() ||
      !Number.isSafeInteger(item.amountKobo) ||
      Number(item.amountKobo) <= 0 ||
      typeof item.type !== "string" ||
      !allowedTypes.includes(item.type as WalletCredit["type"])
    ) {
      throw new PaymentVerificationError("Payment wallet credit is invalid.");
    }
    return {
      userId: item.userId,
      amountKobo: Number(item.amountKobo),
      type: item.type as WalletCredit["type"],
    };
  });
  const totalKobo = Number(settlement.totalKobo);
  const platformKobo = Number(settlement.platformKobo);
  if (
    totalKobo !== expectedTotalKobo ||
    platformKobo < 0 ||
    walletCredits.reduce((sum, credit) => sum + credit.amountKobo, 0) + platformKobo !==
      expectedTotalKobo
  ) {
    throw new PaymentVerificationError(
      "Payment settlement does not balance to the invoice amount.",
    );
  }
  return { totalKobo, platformKobo, walletCredits };
}

export function assertVerifiedTransactionMatchesInvoice(
  invoice: InvoicePaymentIdentity,
  transaction: PaystackTransaction,
): void {
  if (transaction.status !== "success") {
    throw new PaymentVerificationError("Paystack has not confirmed a successful payment.");
  }
  if (
    transaction.reference !== invoice.paymentReference &&
    !invoice.paymentReferences?.includes(transaction.reference)
  ) {
    throw new PaymentVerificationError("Payment reference does not match the invoice.");
  }
  if (transaction.amount !== invoice.amountKobo) {
    throw new PaymentVerificationError("Payment amount does not match the invoice.");
  }
  if (transaction.currency !== invoice.currency || transaction.currency !== "NGN") {
    throw new PaymentVerificationError("Payment currency does not match the invoice.");
  }
  const metadata =
    typeof transaction.metadata === "string"
      ? parseTransactionMetadata(transaction.metadata)
      : transaction.metadata;
  if (!metadata || metadata.paymentId !== invoice.paymentId) {
    throw new PaymentVerificationError("Payment is not linked to this invoice.");
  }
}

function parseTransactionMetadata(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
