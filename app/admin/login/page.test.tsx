import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signInWithEmailAndPassword: vi.fn(),
  setPersistence: vi.fn(),
  getFirebaseUserRole: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: { type: "LOCAL" },
  setPersistence: mocks.setPersistence,
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
}));

vi.mock("@/lib/firebase/user-role", () => ({
  getFirebaseUserRole: mocks.getFirebaseUserRole,
}));

vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import AdminLoginPage from "./page";

describe("AdminLoginPage", () => {
  beforeEach(() => {
    mocks.signInWithEmailAndPassword.mockReset();
    mocks.setPersistence.mockReset();
    mocks.setPersistence.mockResolvedValue(undefined);
    mocks.getFirebaseUserRole.mockReset();
    mocks.replace.mockReset();
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  });

  it("routes an account with an admin claim to the admin workspace", async () => {
    const user = {
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "admin" } }),
    };
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<AdminLoginPage />));
    const form = container.querySelector("form")!;
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "admin@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    await act(async () =>
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );

    expect(user.getIdTokenResult).toHaveBeenCalledWith(true);
    expect(mocks.replace).toHaveBeenCalledWith("/admin");

    await act(async () => root.unmount());
  });

  it("routes a signed-in non-admin to their own workspace", async () => {
    const user = {
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
    };
    mocks.signInWithEmailAndPassword.mockResolvedValue({ user });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<AdminLoginPage />));
    const form = container.querySelector("form")!;
    (container.querySelector('input[name="email"]') as HTMLInputElement).value =
      "owner@example.com";
    (container.querySelector('input[name="password"]') as HTMLInputElement).value = "password1";
    await act(async () =>
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );

    expect(mocks.replace).toHaveBeenCalledWith("/owner");

    await act(async () => root.unmount());
  });

  it("does not offer signup or password reset links", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<AdminLoginPage />));

    expect(container.querySelector('a[href="/auth/signup"]')).toBeNull();
    expect(container.querySelector('a[href="/auth/reset-password"]')).toBeNull();
    expect(container.querySelector('input[name="email"]')).not.toBeNull();
    expect(container.querySelector('input[name="password"]')).not.toBeNull();

    await act(async () => root.unmount());
  });
});
