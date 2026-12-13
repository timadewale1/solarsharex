import { describe, expect, it } from "vitest";
import { calculateJobQuote, calculateSettlement, validateEquipmentRateNgn } from "./calculations";

describe("validateEquipmentRateNgn", () => {
  it("accepts the inclusive minimum and maximum rates", () => {
    expect(validateEquipmentRateNgn(4_000)).toBe(4_000);
    expect(validateEquipmentRateNgn(9_000)).toBe(9_000);
  });

  it.each([3_999, 9_001, 4_000.5, "8500", null])(
    "rejects an invalid per-hectare rate: %s",
    (value) => {
      expect(() => validateEquipmentRateNgn(value)).toThrow();
    },
  );
});

describe("calculateJobQuote", () => {
  it("calculates the requested NGN 22,550 example exactly in kobo", () => {
    expect(calculateJobQuote(8_500, 2)).toEqual({
      ratePerHectareNgn: 8_500,
      hectares: 2,
      baseKobo: 1_700_000,
      bookingAgentFeeKobo: 85_000,
      platformFeeKobo: 170_000,
      transportKobo: 300_000,
      totalKobo: 2_255_000,
    });
  });

  it("accepts positive quarter-hectare increments", () => {
    expect(calculateJobQuote(4_000, 0.25).baseKobo).toBe(100_000);
    expect(calculateJobQuote(8_500, 1.5).baseKobo).toBe(1_275_000);
  });

  it.each([0, -0.25, 0.3, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid farm area: %s",
    (hectares) => {
      expect(() => calculateJobQuote(8_500, hectares)).toThrow();
    },
  );

  it("rounds percentage amounts to the nearest kobo", () => {
    const quote = calculateJobQuote(4_001, 0.25);

    expect(quote.baseKobo).toBe(100_025);
    expect(quote.bookingAgentFeeKobo).toBe(5_001);
    expect(quote.platformFeeKobo).toBe(10_003);
  });
});

describe("calculateSettlement", () => {
  it("splits the base and sends transport to the assigned operator", () => {
    expect(
      calculateSettlement({
        baseKobo: 1_700_000,
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: "operator-1",
        operatorSharePercent: 30,
      }),
    ).toEqual({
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
    });
  });

  it("gives the full base and transport to the owner when owner-operated", () => {
    const settlement = calculateSettlement({
      baseKobo: 100_025,
      bookingAgentId: "agent-1",
      ownerId: "owner-1",
      operatorId: null,
      operatorSharePercent: 0,
    });

    expect(settlement.operatorKobo).toBe(0);
    expect(settlement.ownerKobo).toBe(100_025);
    expect(settlement.transportRecipientId).toBe("owner-1");
    expect(settlement.totalKobo).toBe(415_029);
    expect(settlement.walletCredits.at(-1)).toEqual({
      userId: "owner-1",
      amountKobo: 300_000,
      type: "transport",
    });
  });

  it("assigns all base kobo to the operator at a 100 percent share", () => {
    const settlement = calculateSettlement({
      baseKobo: 100_025,
      bookingAgentId: "agent-1",
      ownerId: "owner-1",
      operatorId: "operator-1",
      operatorSharePercent: 100,
    });

    expect(settlement.operatorKobo).toBe(100_025);
    expect(settlement.ownerKobo).toBe(0);
  });

  it("rejects an invalid operator share", () => {
    expect(() =>
      calculateSettlement({
        baseKobo: 100_000,
        bookingAgentId: "agent-1",
        ownerId: "owner-1",
        operatorId: "operator-1",
        operatorSharePercent: 100.1,
      }),
    ).toThrow();
  });
});
