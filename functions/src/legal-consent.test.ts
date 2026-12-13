import { describe, expect, it } from "vitest";
import {
  buildLegalConsentRecord,
  isCurrentLegalPolicyVersion,
  LEGAL_POLICY_VERSIONS,
} from "./legal-consent";

describe("legal consent", () => {
  it("records the current policy versions and server timestamp", () => {
    const acceptedAt = { serverTimestamp: true };

    expect(buildLegalConsentRecord(acceptedAt)).toEqual({
      termsVersion: LEGAL_POLICY_VERSIONS.terms,
      privacyVersion: LEGAL_POLICY_VERSIONS.privacy,
      acceptedAt,
    });
  });

  it("accepts only the current terms and privacy versions", () => {
    expect(
      isCurrentLegalPolicyVersion(LEGAL_POLICY_VERSIONS.terms, LEGAL_POLICY_VERSIONS.privacy),
    ).toBe(true);
    expect(isCurrentLegalPolicyVersion("old-terms", LEGAL_POLICY_VERSIONS.privacy)).toBe(false);
    expect(isCurrentLegalPolicyVersion(LEGAL_POLICY_VERSIONS.terms, "old-privacy")).toBe(false);
  });
});
