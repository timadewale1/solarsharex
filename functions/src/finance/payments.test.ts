import { describe, expect, it } from "vitest";
import {
  assertVerifiedTransactionMatchesInvoice,
  canApplyVerifiedPayment,
  createPaymentReference,
  getPaymentIdFromVerifiedTransaction,
  validatePaymentSettlement,
} from "./payments";

const invoice = {
  paymentId: "request-1",
  paymentReference: "invoice-ref",
  amountKobo: 2_255_000,
  currency: "NGN",
};

const successfulTransaction = {
  status: "success",
  reference: "invoice-ref",
  amount: 2_255_000,
  currency: "NGN",
  metadata: { paymentId: "request-1" },
  fees: 36_250,
};

describe("assertVerifiedTransactionMatchesInvoice", () => {
  it("accepts only a verified exact-amount NGN transaction linked to the invoice", () => {
    expect(() =>
      assertVerifiedTransactionMatchesInvoice(invoice, successfulTransaction),
    ).not.toThrow();
    expect(() =>
      assertVerifiedTransactionMatchesInvoice(
        {
          ...invoice,
          paymentReference: "latest-attempt",
          paymentReferences: ["invoice-ref", "latest-attempt"],
        },
        successfulTransaction,
      ),
    ).not.toThrow();
  });

  it.each([
    [{ ...successfulTransaction, status: "failed" }],
    [{ ...successfulTransaction, reference: "other-ref" }],
    [{ ...successfulTransaction, amount: 2_254_999 }],
    [{ ...successfulTransaction, currency: "USD" }],
    [{ ...successfulTransaction, metadata: { paymentId: "other-request" } }],
  ])("rejects a mismatched or unsuccessful provider transaction", (transaction) => {
    expect(() => assertVerifiedTransactionMatchesInvoice(invoice, transaction)).toThrow();
  });
});

describe("payment processing idempotency", () => {
  it("extracts an invoice ID only from verified metadata matching its deterministic reference", () => {
    expect(
      getPaymentIdFromVerifiedTransaction({
        ...successfulTransaction,
        reference: createPaymentReference("request-1", 1),
        metadata: { paymentId: "request-1", paymentAttempt: "1" },
      }),
    ).toBe("request-1");
    expect(() =>
      getPaymentIdFromVerifiedTransaction({
        ...successfulTransaction,
        metadata: { paymentId: "other-request", paymentAttempt: "1" },
      }),
    ).toThrow("Payment is not linked to this invoice.");
  });

  it("uses a stable provider reference for the same invoice", () => {
    expect(createPaymentReference("request-1")).toBe(createPaymentReference("request-1"));
    expect(createPaymentReference("request-1")).not.toBe(createPaymentReference("request-2"));
    expect(createPaymentReference("request-1")).toMatch(/^SSX_[a-f0-9]{48}$/);
    expect(createPaymentReference("request-1", 1)).not.toBe(createPaymentReference("request-1"));
  });

  it("does not apply verified credits twice or to closed payment states", () => {
    expect(canApplyVerifiedPayment("pending")).toBe(true);
    expect(canApplyVerifiedPayment("processing")).toBe(true);
    expect(canApplyVerifiedPayment("failed")).toBe(true);
    expect(canApplyVerifiedPayment("paid")).toBe(false);
    expect(canApplyVerifiedPayment("disputed")).toBe(false);
    expect(canApplyVerifiedPayment("refunded")).toBe(false);
  });

  it("requires wallet credits plus platform income to exactly equal the invoice", () => {
    expect(
      validatePaymentSettlement(
        {
          totalKobo: 2_255_000,
          platformKobo: 170_000,
          walletCredits: [
            { userId: "agent-1", amountKobo: 85_000, type: "booking_agent_commission" },
            { userId: "owner-1", amountKobo: 1_190_000, type: "owner_service_share" },
            { userId: "operator-1", amountKobo: 510_000, type: "operator_service_share" },
            { userId: "operator-1", amountKobo: 300_000, type: "transport" },
          ],
        },
        2_255_000,
      ).walletCredits,
    ).toHaveLength(4);
    expect(() =>
      validatePaymentSettlement(
        {
          totalKobo: 2_255_000,
          platformKobo: 170_000,
          walletCredits: [
            { userId: "agent-1", amountKobo: 85_000, type: "booking_agent_commission" },
          ],
        },
        2_255_000,
      ),
    ).toThrow("Payment settlement does not balance to the invoice amount.");
  });
});
