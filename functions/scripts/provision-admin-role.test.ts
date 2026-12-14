import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const scriptPath = resolve(process.cwd(), "functions/scripts/provision-admin-role.mjs");

function runForStderr(args: string[]): string {
  try {
    execFileSync(process.execPath, [scriptPath, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "stderr" in error) {
      const stderr = error.stderr;
      return typeof stderr === "string" ? stderr : Buffer.from(stderr).toString("utf8");
    }
    throw error;
  }
  throw new Error("Expected the provisioning command to reject these options.");
}

describe("provision-admin-role project guards", () => {
  it("rejects a project other than solarsharex before connecting to Firebase", () => {
    expect(runForStderr(["--project", "another-project"])).toContain(
      "This operation only targets Firebase project solarsharex.",
    );
  });

  it("requires the target project to be explicitly selected", () => {
    expect(runForStderr([])).toContain("Pass --project solarsharex explicitly.");
  });
});
