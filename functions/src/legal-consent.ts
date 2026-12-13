export const LEGAL_POLICY_VERSIONS = {
  terms: "2026-12-13-v1",
  privacy: "2026-12-13-v1",
} as const;

export function isCurrentLegalPolicyVersion(termsVersion: unknown, privacyVersion: unknown) {
  return (
    termsVersion === LEGAL_POLICY_VERSIONS.terms &&
    privacyVersion === LEGAL_POLICY_VERSIONS.privacy
  );
}

export function buildLegalConsentRecord(acceptedAt: unknown) {
  return {
    termsVersion: LEGAL_POLICY_VERSIONS.terms,
    privacyVersion: LEGAL_POLICY_VERSIONS.privacy,
    acceptedAt,
  };
}
