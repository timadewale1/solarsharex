import { describe, expect, it } from "vitest";
import { EquipmentPriceUpdateError, validateEquipmentPriceUpdate } from "./equipment-pricing";

describe("validateEquipmentPriceUpdate", () => {
  it.each([4_000, 9_000])("accepts the inclusive rate boundary %i", (rate) => {
    expect(
      validateEquipmentPriceUpdate({
        equipmentOwnerId: "owner-1",
        requesterId: "owner-1",
        pricePerHectareNgn: rate,
      }),
    ).toEqual({ pricePerHectareNgn: rate });
  });

  it.each([3_999, 9_001, 4_000.5])("rejects out-of-range or fractional rate %s", (rate) => {
    expect(() =>
      validateEquipmentPriceUpdate({
        equipmentOwnerId: "owner-1",
        requesterId: "owner-1",
        pricePerHectareNgn: rate,
      }),
    ).toThrow(EquipmentPriceUpdateError);
  });

  it("denies a user who does not own the equipment", () => {
    expect(() =>
      validateEquipmentPriceUpdate({
        equipmentOwnerId: "owner-1",
        requesterId: "owner-2",
        pricePerHectareNgn: 8_000,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: "permission-denied",
      }),
    );
  });
});
