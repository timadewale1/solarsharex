import { describe, expect, it } from "vitest";
import { buildPublicOperatorProfile } from "./operator-directory";

describe("buildPublicOperatorProfile", () => {
  it("returns marketplace-safe fields without residential or identity details", () => {
    const result = buildPublicOperatorProfile("operator-1", {
      fullName: "Ada Operator",
      experience: "Eight years operating pumps",
      services: ["irrigation"],
      address: "Private residential address",
      phone: "+2348000000000",
      governmentIdNumber: "PRIVATE-ID",
      governmentIdUrl: "private-document-url",
    });

    expect(result).toEqual({
      id: "operator-1",
      fullName: "Ada Operator",
      location: "Nearby",
      experience: "Eight years operating pumps",
      services: ["irrigation"],
    });
  });
});
