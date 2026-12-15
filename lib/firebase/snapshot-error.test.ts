import { afterEach, describe, expect, it, vi } from "vitest";
import type { FirestoreError } from "firebase/firestore";
import { snapshotErrorHandler } from "./snapshot-error";

describe("snapshotErrorHandler", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logsSnapshotErrorWithListenerLabel", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("Missing or insufficient permissions."), {
      code: "permission-denied",
    }) as FirestoreError;

    snapshotErrorHandler("owner equipment feed")(error);

    expect(consoleError).toHaveBeenCalledWith(
      "[Firestore listener: owner equipment feed] failed",
      error,
    );
  });
});
