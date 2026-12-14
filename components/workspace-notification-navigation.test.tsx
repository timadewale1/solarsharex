import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/owner",
  onAuthStateChanged: vi.fn(),
  onSnapshot: vi.fn(),
  signOut: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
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
vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, back: mocks.back }),
}));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: mocks.onAuthStateChanged,
  signOut: mocks.signOut,
}));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  where: vi.fn(),
  query: vi.fn(),
  onSnapshot: mocks.onSnapshot,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({}),
  getFirebaseFirestore: () => ({}),
}));
vi.mock("@/components/profile-avatar", () => ({
  ProfileAvatar: () => <span>Profile</span>,
}));
vi.mock("@/components/logout-button", () => ({
  LogoutButton: () => <button type="button">Log out</button>,
}));
vi.mock("@/components/profile-name", () => ({
  ProfileName: ({ fallback }: { fallback: string }) => <span>{fallback}</span>,
}));
vi.mock("@/components/verification-banner", () => ({
  VerificationBanner: () => null,
}));
vi.mock("@/components/iot-owner-poll", () => ({
  IoTOwnerPoll: () => null,
}));
vi.mock("@/components/admin-demo-mode", () => ({
  AdminDemoBanner: () => null,
}));

import { AppShell } from "./app-shell";
import { BookingShell } from "./booking-shell";
import { OperatorShell } from "./operator-shell";
import { OwnerShell } from "./owner-shell";

describe("workspace notification navigation", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.onAuthStateChanged.mockReset();
    mocks.onAuthStateChanged.mockImplementation(
      (_auth: unknown, callback: (user: { uid: string }) => void) => {
        callback({ uid: "user-1" });
        return vi.fn();
      },
    );
    mocks.onSnapshot.mockReset();
    mocks.onSnapshot.mockReturnValue(vi.fn());
    mocks.signOut.mockReset();
    mocks.signOut.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["owner", "/owner/notifications"],
    ["operator", "/operator/notifications"],
    ["booking agent", "/booking/notifications"],
    ["admin", "/admin/notifications"],
  ])("exposes the %s notification page from its sidebar and header", async (role, href) => {
    mocks.pathname = `/${role === "booking agent" ? "booking" : role}`;
    const shell =
      role === "owner" ? (
        <OwnerShell title="Test">Content</OwnerShell>
      ) : role === "operator" ? (
        <OperatorShell title="Test">Content</OperatorShell>
      ) : role === "booking agent" ? (
        <BookingShell title="Test">Content</BookingShell>
      ) : (
        <AppShell>Content</AppShell>
      );
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(shell));

    expect(container.querySelector(`nav a[href="${href}"]`)).not.toBeNull();
    expect(
      container.querySelector(`header a[aria-label^="Notifications"][href="${href}"]`),
    ).not.toBeNull();

    await act(async () => root.unmount());
  });
});
