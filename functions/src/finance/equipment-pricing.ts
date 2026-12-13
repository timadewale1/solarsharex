import { validateEquipmentRateNgn } from "./calculations";

export class EquipmentPriceUpdateError extends Error {
  constructor(
    readonly code: "permission-denied" | "invalid-argument",
    message: string,
  ) {
    super(message);
    this.name = "EquipmentPriceUpdateError";
  }
}

export function validateEquipmentPriceUpdate(input: {
  equipmentOwnerId: string | undefined;
  requesterId: string;
  pricePerHectareNgn: unknown;
}): { pricePerHectareNgn: number } {
  if (!input.equipmentOwnerId || input.equipmentOwnerId !== input.requesterId) {
    throw new EquipmentPriceUpdateError(
      "permission-denied",
      "Only the equipment owner can change its price.",
    );
  }

  try {
    return {
      pricePerHectareNgn: validateEquipmentRateNgn(input.pricePerHectareNgn),
    };
  } catch {
    throw new EquipmentPriceUpdateError(
      "invalid-argument",
      "Equipment price must be a whole NGN amount from 4000 to 9000 per hectare.",
    );
  }
}
