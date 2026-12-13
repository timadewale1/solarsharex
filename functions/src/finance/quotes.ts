import { calculateJobQuote, validateEquipmentRateNgn } from "./calculations";

const BROADCAST_RADIUS_KM = 50;

const EQUIPMENT_SERVICES: Record<string, string> = {
  "irrigation pump": "irrigation",
  thresher: "threshing",
  mill: "milling",
  "haulage vehicle": "haulage",
};

export interface PriceQuoteInput {
  serviceType: string;
  hectares: number;
  latitude: number;
  longitude: number;
}

export interface EquipmentQuoteInput {
  id: string;
  ownerId?: string;
  ownerAvailable?: boolean;
  type?: string;
  availabilityStatus?: string;
  status?: string;
  iotConnected?: boolean;
  latitude?: unknown;
  longitude?: unknown;
  pricePerHectareNgn?: unknown;
}

export interface PriceQuoteCandidate {
  equipmentId: string;
  ratePerHectareNgn: number;
  totalKobo: number;
}

export interface EquipmentPriceQuote {
  candidates: PriceQuoteCandidate[];
  equipmentCount: number;
  minimumTotalKobo: number | null;
  maximumTotalKobo: number | null;
}

export interface StoredPriceQuote {
  agentId: string;
  input: PriceQuoteInput;
  expiresAtMs: number;
  candidates: PriceQuoteCandidate[];
}

function distanceKm(
  first: { latitude: number; longitude: number },
  second: { latitude: number; longitude: number },
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(first.latitude)) *
      Math.cos(radians(second.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isWithinBroadcastRadius(
  first: { latitude: number; longitude: number },
  second: { latitude: number; longitude: number },
): boolean {
  return distanceKm(first, second) <= BROADCAST_RADIUS_KM;
}

export function isEquipmentEligibleForService(
  equipment: EquipmentQuoteInput,
  serviceType: string,
): boolean {
  if (
    equipment.availabilityStatus === "unavailable" ||
    equipment.status === "unavailable" ||
    equipment.ownerAvailable === false ||
    equipment.iotConnected !== true
  ) {
    return false;
  }

  if (typeof equipment.type !== "string") return false;
  try {
    validateEquipmentRateNgn(equipment.pricePerHectareNgn);
  } catch {
    return false;
  }
  const supportedService = EQUIPMENT_SERVICES[equipment.type.trim().toLowerCase()];
  return supportedService === serviceType;
}

export function getEligibleEquipmentIdsForOwner(
  input: PriceQuoteInput,
  ownerId: string,
  equipment: EquipmentQuoteInput[],
  accountAvailable: boolean,
): string[] {
  if (!accountAvailable) return [];
  return calculateEquipmentPriceQuote(
    input,
    equipment.filter((item) => item.ownerId === ownerId),
  ).candidates.map((candidate) => candidate.equipmentId);
}

export function calculateEquipmentPriceQuote(
  input: PriceQuoteInput,
  equipment: EquipmentQuoteInput[],
): EquipmentPriceQuote {
  if (!Object.values(EQUIPMENT_SERVICES).includes(input.serviceType)) {
    throw new Error("Choose a supported service.");
  }
  calculateJobQuote(4_000, input.hectares);
  if (
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90 ||
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    throw new Error("A valid farm location is required to get a price.");
  }

  const candidates: PriceQuoteCandidate[] = [];
  for (const item of equipment) {
    if (!isEquipmentEligibleForService(item, input.serviceType)) continue;
    if (
      item.latitude == null ||
      item.latitude === "" ||
      item.longitude == null ||
      item.longitude === ""
    )
      continue;
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180 ||
      !isWithinBroadcastRadius({ latitude, longitude }, input)
    ) {
      continue;
    }

    try {
      const quote = calculateJobQuote(Number(item.pricePerHectareNgn), input.hectares);
      candidates.push({
        equipmentId: item.id,
        ratePerHectareNgn: quote.ratePerHectareNgn,
        totalKobo: quote.totalKobo,
      });
    } catch {
      continue;
    }
  }

  candidates.sort(
    (first, second) =>
      first.totalKobo - second.totalKobo || first.equipmentId.localeCompare(second.equipmentId),
  );
  return {
    candidates,
    equipmentCount: candidates.length,
    minimumTotalKobo: candidates[0]?.totalKobo ?? null,
    maximumTotalKobo: candidates.at(-1)?.totalKobo ?? null,
  };
}

export function matchesStoredPriceQuote(
  stored: Pick<StoredPriceQuote, "agentId" | "input" | "expiresAtMs">,
  agentId: string,
  input: PriceQuoteInput,
  nowMs: number,
): boolean {
  return (
    stored.agentId === agentId &&
    stored.expiresAtMs > nowMs &&
    stored.input.serviceType === input.serviceType &&
    stored.input.hectares === input.hectares &&
    stored.input.latitude === input.latitude &&
    stored.input.longitude === input.longitude
  );
}

export function matchesPriceQuoteCandidates(
  stored: PriceQuoteCandidate[],
  current: PriceQuoteCandidate[],
): boolean {
  return (
    stored.length === current.length &&
    stored.every(
      (candidate, index) =>
        candidate.equipmentId === current[index]?.equipmentId &&
        candidate.ratePerHectareNgn === current[index]?.ratePerHectareNgn &&
        candidate.totalKobo === current[index]?.totalKobo,
    )
  );
}
