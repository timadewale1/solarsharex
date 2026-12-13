import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendPasswordResetEmail: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  sendPasswordResetEmail: mocks.sendPasswordResetEmail,
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
}));

vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ResetPasswordPage from "./page";

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    mocks.sendPasswordResetEmail.mockReset();
  });

  it("sends a reset email and confirms the request", async () => {
    mocks.sendPasswordResetEmail.mockResolvedValue(undefined);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<ResetPasswordPage />));
    const form = container.querySelector("form");
    const email = container.querySelector<HTMLInputElement>('input[name="email"]');
    expect(form).not.toBeNull();
    expect(email).not.toBeNull();
    email!.value = "person@example.com";
    await act(async () => {
      form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.sendPasswordResetEmail).toHaveBeenCalledWith({}, "person@example.com");
    expect(container.textContent).toContain("If an account exists");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("surfaces reset email delivery failures", async () => {
    mocks.sendPasswordResetEmail.mockRejectedValue(
      Object.assign(new Error("network down"), { code: "auth/network-request-failed" }),
    );
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<ResetPasswordPage />));
    const form = container.querySelector("form");
    const email = container.querySelector<HTMLInputElement>('input[name="email"]');
    email!.value = "person@example.com";
    await act(async () => {
      form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).toContain("could not reach");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
