import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  submitOnboarding: vi.fn(),
  user: {
    uid: "user-1",
    displayName: "Amina Okafor",
    email: "amina@example.com",
    getIdToken: vi.fn().mockResolvedValue("token"),
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
    callback(mocks.user);
    return () => {};
  },
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...parts: string[]) => parts.join("/"),
  onSnapshot: (target: string, callback: (snapshot: unknown) => void) => {
    if (target === "users/user-1") {
      callback({
        exists: () => true,
        data: () => ({ fullName: "Amina Okafor", email: "amina@example.com", role: "asset_owner" }),
      });
    } else {
      callback({ data: () => ({ notifications: true }) });
    }
    return () => {};
  },
}));
vi.mock("firebase/storage", () => ({
  getDownloadURL: vi.fn(),
  ref: vi.fn(),
  uploadBytes: vi.fn(),
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({ currentUser: mocks.user }),
  getFirebaseFirestore: () => ({}),
  getFirebaseStorage: () => ({}),
}));
vi.mock("@/lib/booking-actions", () => ({ submitOnboarding: mocks.submitOnboarding }));
vi.mock("@/components/auth-frame", () => ({
  AuthFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/location-picker", () => ({
  LocationPicker: ({
    value,
    onChange,
    label,
  }: {
    value: { label: string; latitude: string; longitude: string };
    onChange: (value: { label: string; latitude: string; longitude: string }) => void;
    label: string;
  }) => (
    <label>
      {label}
      <input
        aria-label={label}
        value={value.label}
        onChange={(event) => onChange({ ...value, label: event.target.value })}
      />
    </label>
  ),
}));

import OnboardingPage from "./page";

describe("OnboardingPage", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.replace.mockReset();
    mocks.submitOnboarding.mockReset().mockResolvedValue({ status: "pending_review" });
    vi.spyOn(window, "setTimeout").mockImplementation((callback) => {
      return 0 as unknown as ReturnType<typeof setTimeout>;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("accepts a typed address without map coordinates or a map confirmation", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<OnboardingPage />));

    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    const address = container.querySelector<HTMLInputElement>(
      'input[aria-label="Residential or operating address"]',
    );
    if (!address || !setInputValue) throw new Error("The address field was not rendered.");

    await act(async () => {
      setInputValue.call(address, "Kano, Nigeria");
      address.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const form = container.querySelector("form");
    if (!form) throw new Error("The onboarding form was not rendered.");

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(mocks.submitOnboarding).toHaveBeenCalledWith(
      expect.objectContaining({
        address: "Kano, Nigeria",
        latitude: undefined,
        longitude: undefined,
      }),
    );
    await act(async () => root.unmount());
  });
});
