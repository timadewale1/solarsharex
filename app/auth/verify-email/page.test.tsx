import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  sendEmailVerification: vi.fn(),
  replace: vi.fn(),
}));

const storedValues = new Map<string, string>();
const storage = {
  getItem: (key: string) => storedValues.get(key) ?? null,
  setItem: (key: string, value: string) => storedValues.set(key, value),
  removeItem: (key: string) => storedValues.delete(key),
  clear: () => storedValues.clear(),
};

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.onAuthStateChanged,
  sendEmailVerification: mocks.sendEmailVerification,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
}));

vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import VerifyEmailPage from "./page";

describe("VerifyEmailPage", () => {
  const user = {
    uid: "user-1",
    email: "person@example.com",
    emailVerified: false,
    reload: vi.fn(),
  };

  beforeEach(() => {
    storedValues.clear();
    mocks.onAuthStateChanged.mockReset();
    mocks.sendEmailVerification.mockReset().mockResolvedValue(undefined);
    mocks.replace.mockReset();
    user.emailVerified = false;
    user.reload.mockReset();
    vi.stubGlobal("React", React);
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.onAuthStateChanged.mockImplementation(
      (_auth: unknown, listener: (authUser: typeof user) => void) => {
        listener(user);
        return () => {};
      },
    );
  });

  it("keeps resend disabled for 60 seconds after sending the first email", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(1_800_000_000_000));
    storedValues.set("solarsharex_email_verification_sent_user-1", "1800000000000");
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<VerifyEmailPage />));
    expect(container.textContent).toContain("spam folder");
    let resend = container.querySelector("button")!;
    expect(resend.disabled).toBe(true);
    expect(resend.textContent).toContain("60s");

    await act(async () => {
      vi.advanceTimersByTime(59_000);
    });
    resend = container.querySelector("button")!;
    expect(resend.disabled).toBe(true);
    expect(resend.textContent).toContain("1s");

    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    resend = container.querySelector("button")!;
    expect(resend.disabled).toBe(false);
    expect(resend.textContent).toBe("Resend verification email");

    await act(async () => {
      resend.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.sendEmailVerification).toHaveBeenCalledTimes(1);
    expect(storedValues.get("solarsharex_email_verification_sent_user-1")).toBe("1800000060000");
    expect(container.querySelector("button")?.disabled).toBe(true);
    expect(container.textContent).toContain("A new verification email was sent");

    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("continues to onboarding only after refreshing a verified user", async () => {
    window.history.replaceState({}, "", "/auth/verify-email?role=operator&invite=invite-7");
    user.reload.mockImplementation(async () => {
      user.emailVerified = true;
    });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<VerifyEmailPage />));
    const confirm = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("I’ve verified my email"),
    )!;
    await act(async () => {
      confirm.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(mocks.replace).toHaveBeenCalledWith("/onboarding?role=operator&invite=invite-7");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
