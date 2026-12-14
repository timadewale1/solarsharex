import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authCallback: undefined as ((user: { uid: string } | null) => void) | undefined,
  snapshotCallback: undefined as ((snapshot: { size: number }) => void) | undefined,
  snapshotErrorCallback: undefined as ((error: Error) => void) | undefined,
  auth: {},
  firestore: {},
  onAuthStateChanged: vi.fn(),
  onSnapshot: vi.fn(),
  collection: vi.fn(),
  where: vi.fn(),
  query: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.onAuthStateChanged,
}));
vi.mock("firebase/firestore", () => ({
  onSnapshot: mocks.onSnapshot,
  collection: mocks.collection,
  where: mocks.where,
  query: mocks.query,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => mocks.auth,
  getFirebaseFirestore: () => mocks.firestore,
}));

import { NotificationDock } from "./notification-dock";

const Dock = NotificationDock as unknown as React.ComponentType<{ href: string }>;

describe("NotificationDock", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.authCallback = undefined;
    mocks.snapshotCallback = undefined;
    mocks.snapshotErrorCallback = undefined;
    mocks.onAuthStateChanged.mockReset();
    mocks.onSnapshot.mockReset();
    mocks.collection.mockReset();
    mocks.where.mockReset();
    mocks.query.mockReset();
    mocks.onAuthStateChanged.mockImplementation(
      (_auth: unknown, callback: (user: { uid: string } | null) => void) => {
        mocks.authCallback = callback;
        return vi.fn();
      },
    );
    mocks.collection.mockReturnValue("notifications");
    mocks.where.mockImplementation((...args: unknown[]) => args);
    mocks.query.mockImplementation((...args: unknown[]) => args);
    mocks.onSnapshot.mockImplementation(
      (
        _query: unknown,
        callback: (snapshot: { size: number }) => void,
        onError?: (error: Error) => void,
      ) => {
        mocks.snapshotCallback = callback;
        mocks.snapshotErrorCallback = onError;
        return vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("subscribes after auth restoration and shows the unread count at the role destination", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<Dock href="/owner/notifications" />));
    expect(mocks.onSnapshot).not.toHaveBeenCalled();

    await act(async () => mocks.authCallback?.({ uid: "owner-42" }));
    expect(mocks.collection).toHaveBeenCalledWith(mocks.firestore, "notifications");
    expect(mocks.where).toHaveBeenNthCalledWith(1, "userId", "==", "owner-42");
    expect(mocks.where).toHaveBeenNthCalledWith(2, "read", "==", false);

    await act(async () => mocks.snapshotCallback?.({ size: 0 }));
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/owner/notifications");
    expect(link?.getAttribute("aria-label")).toBe("Notifications");

    await act(async () => mocks.snapshotCallback?.({ size: 3 }));
    expect(link?.getAttribute("aria-label")).toBe("Notifications, 3 unread");
    expect(link?.textContent).toContain("3");

    await act(async () => mocks.snapshotCallback?.({ size: 125 }));
    expect(link?.textContent).toContain("125");

    await act(async () => root.unmount());
  });

  it("clears the stale unread badge when the listener fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<Dock href="/owner/notifications" />));
    await act(async () => mocks.authCallback?.({ uid: "owner-42" }));
    await act(async () => mocks.snapshotCallback?.({ size: 125 }));
    expect(container.textContent).toContain("125");

    await act(async () => mocks.snapshotErrorCallback?.(new Error("Firestore unavailable")));

    const link = container.querySelector("a");
    expect(link?.textContent).not.toContain("125");
    expect(link?.getAttribute("aria-label")).toBe("Notifications, unread count unavailable");
    expect(consoleError).toHaveBeenCalledWith(
      "Could not load unread notification count",
      expect.any(Error),
    );

    await act(async () => root.unmount());
  });
});
