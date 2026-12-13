import { httpsCallable } from "firebase/functions";
import { getFirebaseFunctions } from "@/lib/firebase/client";
import type { CreateEnergyRequestInput, CreateEnergyRequestResult } from "@/types/energy-request";

/** Contract: authenticated callable `createServiceRequest` returns { requestId, status, createdAt }. */
export async function createEnergyRequest(
  input: CreateEnergyRequestInput,
): Promise<CreateEnergyRequestResult> {
  const invoke = httpsCallable<CreateEnergyRequestInput, CreateEnergyRequestResult>(
    getFirebaseFunctions(),
    "createServiceRequest",
  );
  const result = await invoke(input);
  return result.data;
}
