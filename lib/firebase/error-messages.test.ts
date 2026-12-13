import { describe, expect, it } from "vitest";
import { mapFirebaseErrorMessage } from "./error-messages";

describe("mapFirebaseErrorMessage", () => {
  it("explains auth sign-in problems clearly", () => {
    expect(mapFirebaseErrorMessage({ code: "auth/wrong-password" }, "auth")).toContain("password");
    expect(mapFirebaseErrorMessage({ code: "auth/invalid-email" }, "auth")).toContain("email");
  });

  it("explains onboarding validation and upload problems", () => {
    expect(mapFirebaseErrorMessage({ code: "invalid-argument" }, "onboarding")).toContain(
      "required details",
    );
    expect(mapFirebaseErrorMessage({ code: "storage/unauthorized" }, "storage")).toContain(
      "upload",
    );
    expect(mapFirebaseErrorMessage({ code: "internal" }, "onboarding")).toContain("system issue");
  });

  it("shows the callable's specific onboarding validation message", () => {
    expect(
      mapFirebaseErrorMessage(
        { code: "functions/invalid-argument", message: "Invalid phone." },
        "onboarding",
      ),
    ).toContain("Invalid phone.");
  });
});
