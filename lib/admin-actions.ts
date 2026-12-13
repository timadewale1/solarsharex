import { httpsCallable } from "firebase/functions";
import { getFirebaseFunctions } from "@/lib/firebase/client";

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

export async function adminListRecords(input: {
  collection: AdminCollection;
  pageSize?: number;
  filters?: Record<string, string | number | boolean>;
  search?: string;
  searchField?: string;
  cursor?: string;
}) {
  const callable = httpsCallable(getFirebaseFunctions(), "adminListRecords");
  return (
    await callable({
      ...input,
      filters: input.filters ?? {},
      search: input.search ?? "",
    })
  ).data as {
    records: Array<Record<string, unknown> & { id: string }>;
    nextCursor: string | null;
  };
}
