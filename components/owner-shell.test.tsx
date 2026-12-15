import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  poller: vi.fn(() => null),
}));

vi.mock("next/link", () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/owner" }));
vi.mock("lucide-react", () => {
  const Icon = () => null;
  return {
    CalendarDays: Icon,
    CircleDollarSign: Icon,
    FileBarChart: Icon,
    FileSignature: Icon,
    Hammer: Icon,
    Inbox: Icon,
    LayoutDashboard: Icon,
    Mail: Icon,
    Menu: Icon,
    Bell: Icon,
    Settings: Icon,
    Tractor: Icon,
    UsersRound: Icon,
    X: Icon,
  };
});
vi.mock("@/components/profile-avatar", () => ({ ProfileAvatar: () => null }));
vi.mock("@/components/brand-logo", () => ({ BrandLogo: () => null }));
vi.mock("@/components/logout-button", () => ({ LogoutButton: () => null }));
vi.mock("@/components/profile-name", () => ({ ProfileName: () => null }));
vi.mock("@/components/verification-banner", () => ({ VerificationBanner: () => null }));
vi.mock("@/components/notification-dock", () => ({ NotificationDock: () => null }));
vi.mock("@/components/iot-owner-poll", () => ({ IoTOwnerPoll: mocks.poller }));

import { OwnerShell } from "./owner-shell";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("OwnerShell", () => {
  it("mounts automatic IoT polling for owner sessions", async () => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const root = createRoot(document.createElement("div"));

    await act(async () => {
      root.render(
        React.createElement(OwnerShell, {
          title: "Overview",
          children: React.createElement("p", null, "Workspace content"),
        }),
      );
    });

    expect(mocks.poller).toHaveBeenCalledOnce();

    await act(async () => root.unmount());
  });
});
