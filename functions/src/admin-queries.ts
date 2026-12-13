export type AdminCollection =
  | "users"
  | "farmers"
  | "equipment"
  | "serviceRequests"
  | "orders"
  | "operatorInvitations"
  | "assignmentAgreements"
  | "payments"
  | "payouts"
  | "wallets"
  | "platformLedger"
  | "notifications"
  | "auditLogs"
  | "workLogs";

type AdminCollectionDefinition = {
  searchFields: string[];
  filterFields: string[];
  orderField: string;
  orderDirection: "asc" | "desc";
  resultFields: string[];
  collectionGroup?: boolean;
};

export const ADMIN_COLLECTIONS: Record<AdminCollection, AdminCollectionDefinition> = {
  users: {
    searchFields: ["fullName", "displayName", "email", "phone"],
    filterFields: ["role", "verificationStatus", "onboardingStatus"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: [
      "fullName",
      "displayName",
      "email",
      "phone",
      "role",
      "verificationStatus",
      "createdAt",
    ],
  },
  farmers: {
    searchFields: ["name", "phone", "community", "farmLocation"],
    filterFields: [],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: ["name", "phone", "community", "farmLocation", "bookingAgentId", "createdAt"],
  },
  equipment: {
    searchFields: ["name", "type", "location"],
    filterFields: ["status", "availabilityStatus", "type"],
    orderField: "updatedAt",
    orderDirection: "desc",
    resultFields: [
      "name",
      "type",
      "ownerId",
      "operatorId",
      "status",
      "availabilityStatus",
      "location",
      "updatedAt",
    ],
  },
  serviceRequests: {
    searchFields: ["serviceType", "location"],
    filterFields: ["status", "serviceType"],
    orderField: "updatedAt",
    orderDirection: "desc",
    resultFields: [
      "requesterId",
      "claimedByOwnerId",
      "assignedOperatorId",
      "equipmentId",
      "serviceType",
      "location",
      "status",
      "updatedAt",
    ],
  },
  orders: {
    searchFields: ["title"],
    filterFields: ["status"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: ["title", "bookingAgentId", "requestIds", "status", "createdAt"],
  },
  operatorInvitations: {
    searchFields: ["operatorEmail", "operatorName"],
    filterFields: ["status", "external"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: [
      "ownerId",
      "operatorId",
      "operatorEmail",
      "operatorName",
      "equipmentId",
      "agreementId",
      "status",
      "external",
      "createdAt",
    ],
  },
  assignmentAgreements: {
    searchFields: ["status"],
    filterFields: ["status"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: ["ownerId", "operatorId", "equipmentId", "status", "createdAt"],
  },
  payments: {
    searchFields: ["paymentReference"],
    filterFields: ["status"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: [
      "requestId",
      "orderId",
      "bookingAgentId",
      "ownerId",
      "operatorId",
      "equipmentId",
      "amountKobo",
      "currency",
      "status",
      "paymentReference",
      "providerTransactionId",
      "createdAt",
      "paidAt",
    ],
  },
  payouts: {
    searchFields: ["transferReference"],
    filterFields: ["status"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: [
      "userId",
      "amountKobo",
      "currency",
      "status",
      "transferReference",
      "transferCode",
      "providerStatus",
      "createdAt",
      "completedAt",
    ],
  },
  wallets: {
    searchFields: [],
    filterFields: [],
    orderField: "updatedAt",
    orderDirection: "desc",
    resultFields: [
      "userId",
      "currency",
      "availableBalanceKobo",
      "heldBalanceKobo",
      "totalBalanceKobo",
      "updatedAt",
    ],
  },
  platformLedger: {
    searchFields: ["providerReference", "type"],
    filterFields: ["type"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: [
      "paymentId",
      "requestId",
      "amountKobo",
      "currency",
      "type",
      "providerFeeKobo",
      "providerReference",
      "createdAt",
    ],
  },
  notifications: {
    searchFields: ["title", "message", "body", "type"],
    filterFields: ["type", "read"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: ["userId", "title", "type", "read", "createdAt"],
  },
  auditLogs: {
    searchFields: ["action"],
    filterFields: ["action"],
    orderField: "createdAt",
    orderDirection: "desc",
    resultFields: ["actorId", "action", "targetId", "createdAt"],
  },
  workLogs: {
    searchFields: ["serviceType", "startLocation", "workLocation", "operatorName"],
    filterFields: ["serviceType", "isJobSession"],
    orderField: "createdAt",
    orderDirection: "desc",
    collectionGroup: true,
    resultFields: [
      "equipmentId",
      "ownerId",
      "operatorId",
      "requestId",
      "operatorName",
      "serviceType",
      "startLocation",
      "workLocation",
      "startLatitude",
      "startLongitude",
      "startedAt",
      "endedAt",
      "durationMinutes",
      "isJobSession",
      "createdAt",
    ],
  },
};

export interface AdminListInput {
  collection: AdminCollection;
  pageSize: number;
  filters: Record<string, string | number | boolean>;
  search: string;
  searchField: string | null;
  cursor: string | null;
}

export function parseAdminListInput(value: unknown): AdminListInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Admin list request is invalid.");
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.collection !== "string" || !(raw.collection in ADMIN_COLLECTIONS)) {
    throw new Error("Unsupported admin collection.");
  }
  const collection = raw.collection as AdminCollection;
  const pageSize = raw.pageSize === undefined ? 25 : Number(raw.pageSize);
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new Error("Page size must be from 1 to 50.");
  }
  const filtersRaw =
    raw.filters && typeof raw.filters === "object" && !Array.isArray(raw.filters)
      ? (raw.filters as Record<string, unknown>)
      : {};
  const filterEntries = Object.entries(filtersRaw);
  if (filterEntries.length > 3) throw new Error("A maximum of three filters is allowed.");
  const filters: Record<string, string | number | boolean> = {};
  for (const [field, filterValue] of filterEntries) {
    if (!ADMIN_COLLECTIONS[collection].filterFields.includes(field)) {
      throw new Error(`Unsupported filter for ${collection}.`);
    }
    if (
      typeof filterValue !== "string" &&
      typeof filterValue !== "number" &&
      typeof filterValue !== "boolean"
    ) {
      throw new Error(`Invalid filter value for ${field}.`);
    }
    filters[field] = filterValue;
  }
  const search = raw.search === undefined ? "" : raw.search;
  if (typeof search !== "string" || search.trim().length > 100) {
    throw new Error("Search must be a string of at most 100 characters.");
  }
  const searchField = raw.searchField === undefined ? null : raw.searchField;
  if (
    searchField !== null &&
    (typeof searchField !== "string" ||
      !ADMIN_COLLECTIONS[collection].searchFields.includes(searchField))
  ) {
    throw new Error(`Unsupported search field for ${collection}.`);
  }
  if (search.trim() && !searchField) {
    throw new Error("Choose a supported field to search.");
  }
  const cursor = raw.cursor === undefined ? null : raw.cursor;
  if (
    cursor !== null &&
    (typeof cursor !== "string" || cursor.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(cursor))
  ) {
    throw new Error("Invalid page cursor.");
  }
  return {
    collection,
    pageSize,
    filters,
    search: search.trim(),
    searchField: searchField as string | null,
    cursor: cursor as string | null,
  };
}

export function encodeAdminCursor(documentPath: string): string {
  return Buffer.from(JSON.stringify({ documentPath }), "utf8").toString("base64url");
}

export function decodeAdminCursor(cursor: string): string {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("documentPath" in parsed) ||
      typeof parsed.documentPath !== "string"
    ) {
      throw new Error();
    }
    return parsed.documentPath;
  } catch {
    throw new Error("Invalid page cursor.");
  }
}

export function isAdminCursorPath(collection: AdminCollection, path: string): boolean {
  if (ADMIN_COLLECTIONS[collection].collectionGroup) {
    return collection === "workLogs" && /^equipment\/[^/]+\/workLogs\/[^/]+$/.test(path);
  }
  return path.startsWith(`${collection}/`) && path.split("/").length === 2;
}
