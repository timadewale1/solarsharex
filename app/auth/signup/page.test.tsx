import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(),
  setPersistence: vi.fn(),
  updateProfile: vi.fn(),
  sendEmailVerification: vi.fn(),
  push: vi.fn(),
  recordLegalConsent: vi.fn(),
}));

const storedValues = new Map<string, string>();
const storage = {
  getItem: (key: string) => storedValues.get(key) ?? null,
  setItem: (key: string, value: string) => storedValues.set(key, value),
  removeItem: (key: string) => storedValues.delete(key),
  clear: () => storedValues.clear(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: { type: "LOCAL" },
  createUserWithEmailAndPassword: mocks.createUserWithEmailAndPassword,
  setPersistence: mocks.setPersistence,
  updateProfile: mocks.updateProfile,
  sendEmailVerification: mocks.sendEmailVerification,
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
}));

vi.mock("@/lib/legal-consent", () => ({
  recordLegalConsent: mocks.recordLegalConsent,
}));

vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import SignupPage from "./page";

describe("SignupPage email verification", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    mocks.createUserWithEmailAndPassword.mockReset();
    mocks.setPersistence.mockReset();
    mocks.setPersistence.mockResolvedValue(undefined);
    mocks.updateProfile.mockReset();
    mocks.sendEmailVerification.mockReset();
    mocks.push.mockReset();
    mocks.recordLegalConsent.mockReset();
    storedValues.clear();
    vi.stubGlobal("localStorage", storage);
    window.history.replaceState({}, "", "/auth/signup");
  });

  it("sends a verification email and preserves the invited operator context", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    window.history.replaceState({}, "", "/auth/signup?invite=invite-7");
    const user = { uid: "user-1", email: "person@example.com", emailVerified: false };
    mocks.createUserWithEmailAndPassword.mockResolvedValue({ user });
    mocks.updateProfile.mockResolvedValue(undefined);
    mocks.recordLegalConsent.mockResolvedValue(undefined);
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<SignupPage />));
    const form = container.querySelector("form")!;
    (container.querySelector('input[name="firstName"]') as HTMLInputElement).value = "Amina";
    (container.querySelector('input[name="lastName"]') as HTMLInputElement).value = "Okafor";
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "person@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    (container.querySelector('input[name="confirm"]') as HTMLInputElement).value = "password1";
    (container.querySelector('input[name="legalConsent"]') as HTMLInputElement).checked = true;

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.recordLegalConsent.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.sendEmailVerification.mock.invocationCallOrder[0],
    );
    expect(mocks.recordLegalConsent).toHaveBeenCalledWith("operator");
    expect(mocks.setPersistence).toHaveBeenCalledWith({}, { type: "LOCAL" });
    expect(mocks.setPersistence.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.createUserWithEmailAndPassword.mock.invocationCallOrder[0],
    );
    expect(mocks.sendEmailVerification).toHaveBeenCalledWith(user);
    expect(mocks.push).toHaveBeenCalledWith("/auth/verify-email?role=operator&invite=invite-7");
    expect(storage.getItem("solarsharex_email_verification_sent_user-1")).toBe("1800000000000");
    expect(storage.getItem("solarsharex_email_verification_role_user-1")).toBe("operator");
    expect(storage.getItem("solarsharex_email_verification_invite_user-1")).toBe("invite-7");

    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keepsInitialSubmitLabelWhileConsentIsPending", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    let resolveConsent!: (value: void) => void;
    const consent = new Promise<void>((resolve) => {
      resolveConsent = resolve;
    });
    const user = { uid: "user-2", email: "person@example.com", emailVerified: false };
    mocks.createUserWithEmailAndPassword.mockResolvedValue({ user });
    mocks.updateProfile.mockResolvedValue(undefined);
    mocks.recordLegalConsent.mockReturnValue(consent);
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<SignupPage />));
    (container.querySelector('input[name="firstName"]') as HTMLInputElement).value = "Amina";
    (container.querySelector('input[name="lastName"]') as HTMLInputElement).value = "Okafor";
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "person@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    (container.querySelector('input[name="confirm"]') as HTMLInputElement).value = "password1";

    await act(async () => {
      container
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const submitButton = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submitButton.textContent).toContain("Creating account…");
    expect(submitButton.textContent).not.toContain("Retry");

    await act(async () => resolveConsent());
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("retriesSetupWithoutRecreatingAuthUser", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    let resolveRetryConsent!: (value: void) => void;
    const retryConsent = new Promise<void>((resolve) => {
      resolveRetryConsent = resolve;
    });
    const user = { uid: "user-3", email: "person@example.com", emailVerified: false };
    mocks.createUserWithEmailAndPassword.mockResolvedValue({ user });
    mocks.updateProfile.mockResolvedValue(undefined);
    mocks.recordLegalConsent
      .mockRejectedValueOnce(new Error("temporary setup failure"))
      .mockReturnValueOnce(retryConsent);
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<SignupPage />));
    (container.querySelector('input[name="firstName"]') as HTMLInputElement).value = "Amina";
    (container.querySelector('input[name="lastName"]') as HTMLInputElement).value = "Okafor";
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "person@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    (container.querySelector('input[name="confirm"]') as HTMLInputElement).value = "password1";
    const form = container.querySelector("form")!;

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    const submitButton = container.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submitButton.textContent).toContain("Retry account setup →");
    expect(submitButton.disabled).toBe(false);

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(submitButton.textContent).toContain("Completing account setup…");
    expect(mocks.createUserWithEmailAndPassword).toHaveBeenCalledTimes(1);

    await act(async () => resolveRetryConsent());
    expect(mocks.push).toHaveBeenCalledWith("/auth/verify-email?role=asset_owner");

    await act(async () => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
