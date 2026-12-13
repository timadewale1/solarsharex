import { httpsCallable } from "firebase/functions";
import { getFirebaseFunctions } from "@/lib/firebase/client";

export const LEGAL_POLICY_VERSIONS = {
  terms: "2026-12-13-v1",
  privacy: "2026-12-13-v1",
} as const;

export async function recordLegalConsent() {
  const record = httpsCallable<
    typeof LEGAL_POLICY_VERSIONS,
    { termsVersion: string; privacyVersion: string; recorded: boolean }
  >(getFirebaseFunctions(), "recordLegalConsent");
  return (await record(LEGAL_POLICY_VERSIONS)).data;
}
