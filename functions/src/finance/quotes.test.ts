import { describe, expect, it } from "vitest";
import {
  calculateEquipmentPriceQuote,
  getEligibleEquipmentIdsForOwner,
  matchesPriceQuoteCandidates,
  matchesStoredPriceQuote,
  type EquipmentQuoteInput,
  type PriceQuoteInput,
} from "./quotes";

const request: PriceQuoteInput = {
  serviceType: "irrigation",
  hectares: 2,
  latitude: 0,
  longitude: 0,
};

function equipment(id: string, overrides: Partial<EquipmentQuoteInput> = {}): EquipmentQuoteInput {
  return {
    id,
    type: "Irrigation pump",
    availabilityStatus: "available",
    status: "available",
    iotConnected: true,
    latitude: 0,
    longitude: 0,
    pricePerHectareNgn: 8_500,
    ...overrides,
  };
}

describe("calculateEquipmentPriceQuote", () => {
  it("calculates a minimum and maximum across nearby available equipment", () => {
    const result = calculateEquipmentPriceQuote(request, [
      equipment("pump-1", { pricePerHectareNgn: 4_000 }),
      equipment("pump-2", { pricePerHectareNgn: 9_000 }),
    ]);

    expect(result.equipmentCount).toBe(2);
    expect(result.minimumTotalKobo).toBe(1_220_000);
    expect(result.maximumTotalKobo).toBe(2_370_000);
    expect(result.candidates.map((candidate) => candidate.equipmentId)).toEqual([
      "pump-1",
      "pump-2",
    ]);
  });

  it("excludes equipment that is unavailable, incapable, or missing a valid price", () => {
    const result = calculateEquipmentPriceQuote(request, [
      equipment("unavailable", { availabilityStatus: "unavailable" }),
      equipment("wrong-service", { type: "Thresher" }),
      equipment("invalid-price", { pricePerHectareNgn: 3_999 }),
    ]);

    expect(result.equipmentCount).toBe(0);
    expect(result.candidates).toEqual([]);
    expect(result.minimumTotalKobo).toBeNull();
    expect(result.maximumTotalKobo).toBeNull();
  });

  it("includes equipment at the 50 kilometer limit and excludes equipment beyond it", () => {
    const longitudeAtFiftyKm = (50 / 6371) * (180 / Math.PI);
    const result = calculateEquipmentPriceQuote(request, [
      equipment("at-limit", { longitude: longitudeAtFiftyKm }),
      equipment("outside-limit", { longitude: longitudeAtFiftyKm + 0.0001 }),
    ]);

    expect(result.candidates.map((candidate) => candidate.equipmentId)).toEqual(["at-limit"]);
  });

  it("does not treat missing equipment coordinates as zero", () => {
    const result = calculateEquipmentPriceQuote(request, [
      equipment("missing-location", { latitude: null, longitude: null }),
    ]);

    expect(result.equipmentCount).toBe(0);
  });

  it.each([
    ["irrigation", "Irrigation pump"],
    ["threshing", "Thresher"],
    ["milling", "Mill"],
    ["haulage", "Haulage vehicle"],
  ])("maps %s requests to %s equipment", (serviceType, equipmentType) => {
    const result = calculateEquipmentPriceQuote({ ...request, serviceType }, [
      equipment("supported", { type: equipmentType }),
      equipment("different", {
        type: equipmentType === "Thresher" ? "Mill" : "Thresher",
      }),
    ]);

    expect(result.candidates.map((candidate) => candidate.equipmentId)).toEqual(["supported"]);
  });

  it("returns an empty result when there are no eligible machines", () => {
    const result = calculateEquipmentPriceQuote(request, [
      equipment("not-connected", { iotConnected: false }),
    ]);

    expect(result).toEqual({
      candidates: [],
      equipmentCount: 0,
      minimumTotalKobo: null,
      maximumTotalKobo: null,
    });
  });

  it("returns only an available owner's nearby equipment that can perform the request", () => {
    const equipmentWithOwners = [
      { ...equipment("owner-near"), ownerId: "owner-1" },
      { ...equipment("owner-far", { latitude: 1 }), ownerId: "owner-1" },
      { ...equipment("other-owner"), ownerId: "owner-2" },
      { ...equipment("owner-unavailable", { status: "unavailable" }), ownerId: "owner-1" },
      {
        ...equipment("missing-availability", {
          availabilityStatus: undefined,
          status: undefined,
        }),
        ownerId: "owner-1",
      },
    ];

    expect(getEligibleEquipmentIdsForOwner(request, "owner-1", equipmentWithOwners, true)).toEqual([
      "missing-availability",
      "owner-near",
    ]);
    expect(getEligibleEquipmentIdsForOwner(request, "owner-1", equipmentWithOwners, false)).toEqual(
      [],
    );
  });

  it("excludes equipment belonging to an account marked unavailable", () => {
    const result = calculateEquipmentPriceQuote(request, [
      equipment("owner-unavailable", { ownerAvailable: false }),
    ]);

    expect(result.equipmentCount).toBe(0);
  });

  it("rejects an invalid farm map coordinate", () => {
    expect(() =>
      calculateEquipmentPriceQuote({ ...request, latitude: 91 }, [equipment("pump-1")]),
    ).toThrow("A valid farm location is required to get a price.");
  });
});

describe("matchesStoredPriceQuote", () => {
  const stored = {
    agentId: "agent-1",
    input: request,
    expiresAtMs: 120_000,
  };

  it("accepts a matching unexpired quote", () => {
    expect(matchesStoredPriceQuote(stored, "agent-1", request, 60_000)).toBe(true);
  });

  it("rejects expired, altered, or other-agent quotes", () => {
    expect(matchesStoredPriceQuote(stored, "agent-1", request, 120_000)).toBe(false);
    expect(matchesStoredPriceQuote(stored, "agent-1", { ...request, hectares: 1.75 }, 60_000)).toBe(
      false,
    );
    expect(matchesStoredPriceQuote(stored, "agent-2", request, 60_000)).toBe(false);
  });

  it("rejects a quote when a candidate's current price or availability changes", () => {
    const storedCandidates = [
      { equipmentId: "pump-1", ratePerHectareNgn: 8_500, totalKobo: 2_255_000 },
    ];

    expect(
      matchesPriceQuoteCandidates(storedCandidates, [
        { equipmentId: "pump-1", ratePerHectareNgn: 9_000, totalKobo: 2_370_000 },
      ]),
    ).toBe(false);
    expect(matchesPriceQuoteCandidates(storedCandidates, [])).toBe(false);
  });
});
