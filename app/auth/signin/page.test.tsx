import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signInWithEmailAndPassword: vi.fn(),
  setPersistence: vi.fn(),
  getDoc: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
}));

const storage = {
  getItem: vi.fn(() => null),
  setItem: vi.fn(),
  removeItem: vi.fn(),
};

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: { type: "LOCAL" },
  setPersistence: mocks.setPersistence,
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
}));

vi.mock("firebase/firestore", () => ({
  doc: vi.fn(),
  getDoc: mocks.getDoc,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
  getFirebaseFirestore: () => ({}),
}));

vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import SigninPage from "./page";

describe("SigninPage email verification", () => {
  beforeEach(() => {
    mocks.signInWithEmailAndPassword.mockReset();
    mocks.setPersistence.mockReset();
    mocks.setPersistence.mockResolvedValue(undefined);
    mocks.getDoc.mockReset();
    mocks.push.mockReset();
    mocks.replace.mockReset();
    vi.stubGlobal("React", React);
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  });

  it("routes an unverified account to verification before opening the workspace", async () => {
    const user = {
      uid: "operator-1",
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "operator" } }),
    };
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user });
    mocks.getDoc.mockResolvedValue({ data: () => ({ role: "operator" }) });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<SigninPage />));
    const form = container.querySelector("form")!;
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "operator@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(user.reload).toHaveBeenCalledOnce();
    expect(mocks.setPersistence).toHaveBeenCalledWith({}, { type: "LOCAL" });
    expect(mocks.setPersistence.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.signInWithEmailAndPassword.mock.invocationCallOrder[0],
    );
    expect(mocks.push).toHaveBeenCalledWith("/auth/verify-email?role=operator");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("shows a pending state and blocks duplicate sign-in submissions", async () => {
    let finishSignIn!: (result: { user: Record<string, unknown> }) => void;
    const user = {
      uid: "operator-2",
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "operator" } }),
    };
    mocks.signInWithEmailAndPassword.mockReturnValue(
      new Promise((resolve) => {
        finishSignIn = resolve;
      }),
    );
    mocks.getDoc.mockResolvedValue({ data: () => ({ role: "operator" }) });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<SigninPage />));
    const form = container.querySelector("form")!;
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "operator@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });

    const button = form.querySelector<HTMLButtonElement>("button:not([type='button'])")!;
    expect(button.textContent).toContain("Signing in…");
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledOnce();

    await act(async () => finishSignIn({ user }));
    expect(mocks.push).toHaveBeenCalledWith("/auth/verify-email?role=operator");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
});
