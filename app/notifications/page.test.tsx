import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authStateChanged: vi.fn(),
  authCallback: undefined as ((user: unknown) => void) | undefined,
  getDoc: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.authStateChanged,
}));
vi.mock("firebase/firestore", () => ({
  doc: vi.fn(),
  getDoc: mocks.getDoc,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
  getFirebaseFirestore: () => ({}),
}));
vi.mock("@/components/owner-shell", () => ({
  OwnerShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/notification-center", () => ({
  NotificationCenter: () => <p>Inbox content</p>,
}));
vi.mock("@/components/notification-permission", () => ({
  NotificationPermission: () => <p>Push opt-in</p>,
}));

import NotificationsPage from "./page";

describe("NotificationsPage legacy routing", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.authStateChanged.mockReset();
    mocks.getDoc.mockReset();
    mocks.replace.mockReset();
    mocks.authCallback = undefined;
    mocks.authStateChanged.mockImplementation(
      (_auth: unknown, callback: (user: unknown) => void) => {
        mocks.authCallback = callback;
        return vi.fn();
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["asset_owner", "/owner/notifications"],
    ["operator", "/operator/notifications"],
    ["booking_agent", "/booking/notifications"],
    ["admin", "/admin/notifications"],
    ["operations", "/admin/notifications"],
    ["superadmin", "/admin/notifications"],
  ])("routes %s to %s", async (role, destination) => {
    const user = {
      uid: "user-1",
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role } }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));

    expect(mocks.replace).toHaveBeenCalledWith(destination);

    await act(async () => root.unmount());
  });

  it("uses the profile role when the token has no role claim", async () => {
    mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ role: "operator" }) });
    const user = {
      uid: "user-1",
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));

    expect(mocks.replace).toHaveBeenCalledWith("/operator/notifications");

    await act(async () => root.unmount());
  });

  it("does not use a role from a profile document that does not exist", async () => {
    mocks.getDoc.mockResolvedValue({ exists: () => false, data: () => ({ role: "operator" }) });
    const user = {
      uid: "user-1",
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));

    expect(mocks.replace).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("ignores a pending role lookup after the user signs out", async () => {
    let resolveToken: ((token: { claims: { role: string } }) => void) | undefined;
    const user = {
      uid: "operator-1",
      getIdTokenResult: () =>
        new Promise<{ claims: { role: string } }>((resolve) => {
          resolveToken = resolve;
        }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));
    await act(async () => mocks.authCallback?.(null));
    await act(async () => resolveToken?.({ claims: { role: "operator" } }));

    expect(mocks.replace).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("ignores a pending role lookup after the route unmounts", async () => {
    let resolveToken: ((token: { claims: { role: string } }) => void) | undefined;
    const user = {
      uid: "operator-1",
      getIdTokenResult: () =>
        new Promise<{ claims: { role: string } }>((resolve) => {
          resolveToken = resolve;
        }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));
    await act(async () => root.unmount());
    await act(async () => resolveToken?.({ claims: { role: "operator" } }));

    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("keeps a standalone inbox for roles without a workspace shell", async () => {
    const user = {
      uid: "farmer-1",
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "farmer" } }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<NotificationsPage />));
    await act(async () => mocks.authCallback?.(user));

    expect(mocks.replace).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Inbox content");

    await act(async () => root.unmount());
  });
});
