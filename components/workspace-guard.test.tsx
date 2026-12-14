import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/owner/equipment",
  authStateChanged: vi.fn(),
  signOut: vi.fn(),
  replace: vi.fn(),
  authCallback: undefined as ((user: unknown) => void) | undefined,
}));
const storedValues = new Map<string, string>();
const storage = {
  getItem: (key: string) => storedValues.get(key) ?? null,
  setItem: (key: string, value: string) => storedValues.set(key, value),
  removeItem: (key: string) => storedValues.delete(key),
  clear: () => storedValues.clear(),
};

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.authStateChanged,
  signOut: mocks.signOut,
}));
vi.mock("@/lib/firebase/client", () => ({
  firebaseIsConfigured: () => true,
  getFirebaseAuth: () => ({}),
}));
vi.mock("@/components/admin-workspace-gate", () => ({
  AdminWorkspaceGate: ({ children }: { children: React.ReactNode }) => children,
}));

import { WorkspaceGuard } from "./workspace-guard";

describe("WorkspaceGuard", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
    mocks.authStateChanged.mockReset();
    mocks.signOut.mockReset();
    mocks.signOut.mockResolvedValue(undefined);
    mocks.replace.mockReset();
    mocks.pathname = "/owner/equipment";
    mocks.authCallback = undefined;
    mocks.authStateChanged.mockImplementation(
      (_auth: unknown, callback: (user: unknown) => void) => {
        mocks.authCallback = callback;
        return vi.fn();
      },
    );
    window.localStorage.setItem("solarsharex_session_expires_at", "1");
  });
  afterEach(() => {
    storage.clear();
    vi.unstubAllGlobals();
  });

  it("protects dashboard routes and keeps signed-in users authenticated across route changes", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = () =>
      root.render(
        <WorkspaceGuard>
          <p>Private dashboard</p>
        </WorkspaceGuard>,
      );

    await act(async () => render());
    expect(container.textContent).not.toContain("Private dashboard");
    expect(mocks.replace).not.toHaveBeenCalled();

    await act(async () => mocks.authCallback?.({ uid: "owner-1" }));
    expect(container.textContent).toContain("Private dashboard");

    mocks.pathname = "/owner/earnings";
    await act(async () => render());
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Private dashboard");

    await act(async () => {
      mocks.authCallback?.(null);
    });
    expect(mocks.replace).toHaveBeenCalledWith("/auth/signin");
    expect(container.textContent).not.toContain("Private dashboard");

    await act(async () => root.unmount());
  });
});
