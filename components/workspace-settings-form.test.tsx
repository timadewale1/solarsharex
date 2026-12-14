import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  onSnapshot: vi.fn(),
  doc: vi.fn(),
  requestPermission: vi.fn(),
  registerServiceWorker: vi.fn(),
  getMessaging: vi.fn(),
  getToken: vi.fn(),
  registerNotificationToken: vi.fn(),
  saveWorkspaceSettings: vi.fn(),
  auth: { currentUser: { uid: "user-1" } },
  firestore: {},
  app: {},
  messaging: {},
}));

vi.mock("firebase/firestore", () => ({
  doc: mocks.doc,
  onSnapshot: mocks.onSnapshot,
}));
vi.mock("firebase/messaging", () => ({
  getMessaging: mocks.getMessaging,
  getToken: mocks.getToken,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => mocks.auth,
  getFirebaseFirestore: () => mocks.firestore,
  getFirebaseApp: () => mocks.app,
}));
vi.mock("@/lib/booking-actions", () => ({
  registerNotificationToken: mocks.registerNotificationToken,
  saveWorkspaceSettings: mocks.saveWorkspaceSettings,
}));

import { WorkspaceSettingsForm } from "./workspace-settings-form";

async function renderSettings(role: "asset_owner" | "operator" | "booking_agent") {
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<WorkspaceSettingsForm role={role} />));
  return { container, root };
}

function enablePushButton(container: HTMLElement) {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes("Enable notifications"),
  );
  if (!button) throw new Error("Push opt-in button was not rendered in Settings.");
  return button;
}

describe("WorkspaceSettingsForm push opt-in", () => {
  let originalServiceWorker: PropertyDescriptor | undefined;

  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_VAPID_KEY", "");
    vi.stubGlobal("Notification", { requestPermission: mocks.requestPermission });
    originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register: mocks.registerServiceWorker },
    });

    mocks.onSnapshot.mockReset();
    mocks.onSnapshot.mockImplementation(
      (_reference: unknown, callback: (snapshot: unknown) => void) => {
        callback({ data: () => ({ notifications: true, available: true }) });
        return vi.fn();
      },
    );
    mocks.doc.mockReset();
    mocks.doc.mockReturnValue("workspace-preferences");
    mocks.requestPermission.mockReset();
    mocks.requestPermission.mockResolvedValue("denied");
    mocks.registerServiceWorker.mockReset();
    mocks.registerServiceWorker.mockResolvedValue("service-worker-registration");
    mocks.getMessaging.mockReset();
    mocks.getMessaging.mockReturnValue(mocks.messaging);
    mocks.getToken.mockReset();
    mocks.getToken.mockResolvedValue("fcm-test-token");
    mocks.registerNotificationToken.mockReset();
    mocks.registerNotificationToken.mockResolvedValue({ registered: true });
    mocks.saveWorkspaceSettings.mockReset();
  });

  afterEach(() => {
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    } else {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(["asset_owner", "operator", "booking_agent"] as const)(
    "shows push opt-in and preserves existing settings for %s",
    async (role) => {
      const { container, root } = await renderSettings(role);

      expect(container.textContent).toContain("In-app notifications");
      expect(container.textContent).toContain("Push notifications");
      expect(enablePushButton(container)).toBeTruthy();
      expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(
        role === "booking_agent" ? 1 : 2,
      );

      await act(async () => root.unmount());
    },
  );

  it("reports when browser permission is denied and does not register a token", async () => {
    mocks.requestPermission.mockResolvedValue("denied");
    const { container, root } = await renderSettings("asset_owner");

    await act(async () => enablePushButton(container).click());

    expect(container.textContent).toContain("Notifications remain disabled.");
    expect(mocks.getToken).not.toHaveBeenCalled();
    expect(mocks.registerNotificationToken).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("reports missing VAPID configuration without attempting token registration", async () => {
    mocks.requestPermission.mockResolvedValue("granted");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_VAPID_KEY", "");
    const { container, root } = await renderSettings("operator");

    await act(async () => enablePushButton(container).click());

    expect(container.textContent).toContain("Web push is not configured yet.");
    expect(mocks.getToken).not.toHaveBeenCalled();
    expect(mocks.registerNotificationToken).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("registers the browser token after permission is granted", async () => {
    mocks.requestPermission.mockResolvedValue("granted");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_VAPID_KEY", "test-vapid-key");
    const { container, root } = await renderSettings("booking_agent");

    await act(async () => enablePushButton(container).click());

    expect(mocks.getToken).toHaveBeenCalledWith(mocks.messaging, {
      vapidKey: "test-vapid-key",
      serviceWorkerRegistration: "service-worker-registration",
    });
    expect(mocks.registerNotificationToken).toHaveBeenCalledWith("fcm-test-token");
    expect(container.textContent).toContain("Notifications enabled.");

    await act(async () => root.unmount());
  });
});
