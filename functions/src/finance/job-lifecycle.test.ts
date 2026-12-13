import { describe, expect, it } from "vitest";
import {
  buildInvoiceRecord,
  canAdvanceServiceRequestProgress,
  canCompleteServiceRequest,
  createAssignmentPriceSnapshot,
  getVerificationAuditData,
  matchesCurrentScheduleProposal,
} from "./job-lifecycle";

describe("createAssignmentPriceSnapshot", () => {
  it("uses the current equipment price and locked agreement share", () => {
    expect(
      createAssignmentPriceSnapshot({
        equipmentId: "equipment-1",
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: "operator-1",
        agreementId: "agreement-1",
        operatorSharePercent: 30,
        pricePerHectareNgn: 8_500,
        hectares: 2,
      }),
    ).toEqual({
      equipmentId: "equipment-1",
      bookingAgentId: "agent-1",
      ownerId: "owner-1",
      operatorId: "operator-1",
      agreementId: "agreement-1",
      operatorSharePercent: 30,
      ratePerHectareNgn: 8_500,
      hectares: 2,
      baseKobo: 1_700_000,
      bookingAgentFeeKobo: 85_000,
      platformFeeKobo: 170_000,
      transportKobo: 300_000,
      totalKobo: 2_255_000,
    });
  });

  it("rejects an operator assignment without a locked agreement reference", () => {
    expect(() =>
      createAssignmentPriceSnapshot({
        equipmentId: "equipment-1",
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: "operator-1",
        agreementId: null,
        operatorSharePercent: 30,
        pricePerHectareNgn: 8_500,
        hectares: 2,
      }),
    ).toThrow("A locked operator agreement is required for this assignment.");
  });

  it("rejects an assignment when the equipment price or area is invalid", () => {
    expect(() =>
      createAssignmentPriceSnapshot({
        equipmentId: "equipment-1",
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: null,
        agreementId: null,
        operatorSharePercent: 0,
        pricePerHectareNgn: 9_001,
        hectares: 1,
      }),
    ).toThrow();
    expect(() =>
      createAssignmentPriceSnapshot({
        equipmentId: "equipment-1",
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: null,
        agreementId: null,
        operatorSharePercent: 0,
        pricePerHectareNgn: 8_500,
        hectares: 1.1,
      }),
    ).toThrow();
  });
});

describe("buildInvoiceRecord", () => {
  it("creates a pending invoice from the immutable assignment price", () => {
    const snapshot = createAssignmentPriceSnapshot({
      equipmentId: "equipment-1",
      bookingAgentId: "agent-1",
      ownerId: "owner-1",
      operatorId: "operator-1",
      agreementId: "agreement-1",
      operatorSharePercent: 30,
      pricePerHectareNgn: 8_500,
      hectares: 2,
    });

    expect(buildInvoiceRecord("request-1", snapshot)).toEqual({
      paymentId: "request-1",
      requestId: "request-1",
      bookingAgentId: "agent-1",
      ownerId: "owner-1",
      operatorId: "operator-1",
      equipmentId: "equipment-1",
      agreementId: "agreement-1",
      amountKobo: 2_255_000,
      currency: "NGN",
      status: "pending",
      priceSnapshot: snapshot,
      settlement: {
        bookingAgentKobo: 85_000,
        platformKobo: 170_000,
        ownerKobo: 1_190_000,
        operatorKobo: 510_000,
        transportKobo: 300_000,
        transportRecipientId: "operator-1",
        totalKobo: 2_255_000,
        walletCredits: [
          { userId: "agent-1", amountKobo: 85_000, type: "booking_agent_commission" },
          { userId: "owner-1", amountKobo: 1_190_000, type: "owner_service_share" },
          { userId: "operator-1", amountKobo: 510_000, type: "operator_service_share" },
          { userId: "operator-1", amountKobo: 300_000, type: "transport" },
        ],
      },
    });
  });
});

describe("canCompleteServiceRequest", () => {
  it("allows only the assigned operator to complete operator-assigned work", () => {
    const job = {
      status: "in_progress",
      claimedByOwnerId: "owner-1",
      assignedOperatorId: "operator-1",
      ownerOperated: false,
    };

    expect(canCompleteServiceRequest(job, "operator-1", "operator")).toBe(true);
    expect(canCompleteServiceRequest(job, "operator-2", "operator")).toBe(false);
    expect(canCompleteServiceRequest(job, "owner-1", "asset_owner")).toBe(false);
    expect(
      canCompleteServiceRequest({ ...job, status: "confirmed" }, "operator-1", "operator"),
    ).toBe(false);
    expect(
      canCompleteServiceRequest({ ...job, status: "en_route" }, "operator-1", "operator"),
    ).toBe(false);
  });

  it("allows the claiming owner to complete owner-operated work", () => {
    const job = {
      status: "in_progress",
      claimedByOwnerId: "owner-1",
      assignedOperatorId: null,
      ownerOperated: true,
    };

    expect(canCompleteServiceRequest(job, "owner-1", "asset_owner")).toBe(true);
    expect(canCompleteServiceRequest(job, "owner-2", "asset_owner")).toBe(false);
    expect(
      canCompleteServiceRequest({ ...job, status: "completed" }, "owner-1", "asset_owner"),
    ).toBe(false);
  });
});

describe("canAdvanceServiceRequestProgress", () => {
  const job = {
    status: "confirmed",
    claimedByOwnerId: "owner-1",
    assignedOperatorId: "operator-1",
    ownerOperated: false,
  };

  it("allows only the assigned worker to advance through the next status", () => {
    expect(canAdvanceServiceRequestProgress(job, "operator-1", "operator", "en_route")).toBe(true);
    expect(
      canAdvanceServiceRequestProgress(
        { ...job, status: "en_route" },
        "operator-1",
        "operator",
        "in_progress",
      ),
    ).toBe(true);
    expect(canAdvanceServiceRequestProgress(job, "operator-2", "operator", "en_route")).toBe(false);
    expect(
      canAdvanceServiceRequestProgress(
        { ...job, status: "en_route" },
        "operator-1",
        "operator",
        "confirmed",
      ),
    ).toBe(false);
  });

  it("allows the claiming owner to advance owner-operated equipment only", () => {
    const ownerJob = { ...job, assignedOperatorId: null, ownerOperated: true };
    expect(canAdvanceServiceRequestProgress(ownerJob, "owner-1", "asset_owner", "en_route")).toBe(
      true,
    );
    expect(
      canAdvanceServiceRequestProgress(
        { ...ownerJob, status: "en_route" },
        "owner-1",
        "asset_owner",
        "in_progress",
      ),
    ).toBe(true);
    expect(
      canAdvanceServiceRequestProgress(ownerJob, "owner-1", "asset_owner", "in_progress"),
    ).toBe(false);
  });
});

describe("matchesCurrentScheduleProposal", () => {
  it("accepts only a well-formed confirmation that matches the current proposal", () => {
    expect(matchesCurrentScheduleProposal("2026-03-14T09:30", "2026-03-14T09:30")).toBe(true);
    expect(matchesCurrentScheduleProposal("2026-03-14T09:30", "2026-03-14T10:00")).toBe(false);
    expect(matchesCurrentScheduleProposal("2026-02-30T09:30", "2026-02-30T09:30")).toBe(false);
    expect(matchesCurrentScheduleProposal("2026-03-14T24:00", "2026-03-14T24:00")).toBe(false);
  });
});

describe("getVerificationAuditData", () => {
  it("keeps normal booking-agent verification separate from admin exceptions", () => {
    expect(getVerificationAuditData("booking_agent")).toEqual({
      verifierRole: "booking_agent",
      isException: false,
      reason: null,
    });
  });

  it("requires and records a reason for operations or admin verification", () => {
    expect(getVerificationAuditData("admin", "Booking agent account is unavailable.")).toEqual({
      verifierRole: "admin",
      isException: true,
      reason: "Booking agent account is unavailable.",
    });
    expect(() => getVerificationAuditData("operations")).toThrow(
      "An exception reason is required for operations verification.",
    );
  });
});
