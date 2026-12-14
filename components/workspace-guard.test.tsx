import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/owner/equipment",
  authStateChanged: vi.fn(),
  firebaseIsConfigured: vi.fn(() => true),
  signOut: vi.fn(),
  replace: vi.fn(),
  authCallback: undefined as ((user: unknown) => void) | undefined,
  doc: vi.fn(),
  getDoc: vi.fn(),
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
vi.mock("firebase/firestore", () => ({
  doc: mocks.doc,
  getDoc: mocks.getDoc,
}));
vi.mock("@/lib/firebase/client", () => ({
  firebaseIsConfigured: mocks.firebaseIsConfigured,
  getFirebaseAuth: () => ({}),
  getFirebaseFirestore: () => ({}),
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
    mocks.firebaseIsConfigured.mockReset();
    mocks.firebaseIsConfigured.mockReturnValue(true);
    mocks.signOut.mockReset();
    mocks.signOut.mockResolvedValue(undefined);
    mocks.replace.mockReset();
    mocks.doc.mockReset();
    mocks.getDoc.mockReset();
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
    vi.restoreAllMocks();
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

    await act(async () =>
      mocks.authCallback?.({
        uid: "owner-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
      }),
    );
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

  it("redirects an authenticated operator away from the owner shell", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "operator-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "operator" } }),
      }),
    );

    expect(container.textContent).not.toContain("Owner dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/operator");

    await act(async () => root.unmount());
  });

  it("uses the token claim instead of a conflicting profile role", async () => {
    mocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ role: "operator" }),
    });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "owner-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
      }),
    );

    expect(container.textContent).toContain("Owner dashboard");
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.getDoc).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("uses the profile role when the token claim is missing", async () => {
    mocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ role: "operator" }),
    });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "operator-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
      }),
    );

    expect(container.textContent).not.toContain("Owner dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/operator");

    await act(async () => root.unmount());
  });

  it("redirects users without a workspace role to onboarding", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "farmer-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "farmer" } }),
      }),
    );

    expect(container.textContent).not.toContain("Owner dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/onboarding");

    await act(async () => root.unmount());
  });

  it("routes signed-out admin pages to the dedicated login", async () => {
    mocks.pathname = "/admin/requests";
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin requests</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () => mocks.authCallback?.(null));

    expect(container.textContent).not.toContain("Admin requests");
    expect(mocks.replace).toHaveBeenCalledWith("/admin/login");

    await act(async () => root.unmount());
  });

  it("routes admin pages to the dedicated login when Firebase is not configured", async () => {
    mocks.pathname = "/admin";
    mocks.firebaseIsConfigured.mockReturnValue(false);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin dashboard</p>
        </WorkspaceGuard>,
      ),
    );

    expect(container.textContent).not.toContain("Admin dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/admin/login");

    await act(async () => root.unmount());
  });

  it("keeps the admin shell for users with a trusted admin claim", async () => {
    mocks.pathname = "/admin";
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "admin-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "admin" } }),
      }),
    );

    expect(container.textContent).toContain("Admin dashboard");

    await act(async () => root.unmount());
  });

  it("routes signed-in non-admins to their own workspace", async () => {
    mocks.pathname = "/admin";
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "owner-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
      }),
    );

    expect(container.textContent).not.toContain("Admin dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/owner");

    await act(async () => root.unmount());
  });

  it("does not grant admin access from a profile role without the token claim", async () => {
    mocks.pathname = "/admin";
    mocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ role: "admin" }),
    });
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "profile-admin-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
      }),
    );

    expect(container.textContent).not.toContain("Admin dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/onboarding");

    await act(async () => root.unmount());
  });

  it("leaves the dedicated admin login route public", async () => {
    mocks.pathname = "/admin/login";
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Admin login</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () => mocks.authCallback?.(null));

    expect(container.textContent).toContain("Admin login");
    expect(mocks.replace).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("does not render a protected shell when role lookup fails", async () => {
    mocks.getDoc.mockRejectedValue(new Error("profile unavailable"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "owner-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: {} }),
      }),
    );

    expect(container.textContent).not.toContain("Owner dashboard");
    expect(container.textContent).toContain("Unable to verify your workspace access");
    expect(consoleError).toHaveBeenCalledWith("Could not verify workspace role", expect.any(Error));

    await act(async () => root.unmount());
  });

  it("does not restore access when auth signs out during role verification", async () => {
    let resolveToken: ((result: { claims: { role: string } }) => void) | undefined;
    const user = {
      uid: "owner-1",
      getIdTokenResult: () =>
        new Promise<{ claims: { role: string } }>((resolve) => {
          resolveToken = resolve;
        }),
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () => mocks.authCallback?.(user));
    await act(async () => mocks.authCallback?.(null));
    await act(async () => resolveToken?.({ claims: { role: "asset_owner" } }));

    expect(container.textContent).not.toContain("Owner dashboard");
    expect(mocks.replace).toHaveBeenCalledWith("/auth/signin");

    await act(async () => root.unmount());
  });

  it("hides the old shell while verifying a different signed-in user", async () => {
    let resolveToken: ((result: { claims: { role: string } }) => void) | undefined;
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Owner dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () =>
      mocks.authCallback?.({
        uid: "owner-1",
        getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
      }),
    );
    expect(container.textContent).toContain("Owner dashboard");

    await act(async () =>
      mocks.authCallback?.({
        uid: "operator-1",
        getIdTokenResult: () =>
          new Promise<{ claims: { role: string } }>((resolve) => {
            resolveToken = resolve;
          }),
      }),
    );
    expect(container.textContent).not.toContain("Owner dashboard");

    await act(async () => resolveToken?.({ claims: { role: "operator" } }));
    expect(mocks.replace).toHaveBeenCalledWith("/operator");
    expect(container.textContent).not.toContain("Owner dashboard");

    await act(async () => root.unmount());
  });

  it("does not render the previous role shell while checking a new workspace path", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const owner = {
      uid: "owner-1",
      getIdTokenResult: vi.fn().mockResolvedValue({ claims: { role: "asset_owner" } }),
    };

    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Private dashboard</p>
        </WorkspaceGuard>,
      ),
    );
    await act(async () => mocks.authCallback?.(owner));
    expect(container.textContent).toContain("Private dashboard");

    mocks.pathname = "/operator";
    await act(async () =>
      root.render(
        <WorkspaceGuard>
          <p>Private dashboard</p>
        </WorkspaceGuard>,
      ),
    );

    expect(container.textContent).not.toContain("Private dashboard");
    await act(async () => mocks.authCallback?.(owner));
    expect(mocks.replace).toHaveBeenCalledWith("/owner");

    await act(async () => root.unmount());
  });
});
