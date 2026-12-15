import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createEquipment: vi.fn(),
  createExternalOperatorInvitation: vi.fn(),
  push: vi.fn(),
  fetch: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
}));

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/components/owner-shell", () => ({
  OwnerShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({
    currentUser: { uid: "owner-1", getIdToken: vi.fn().mockResolvedValue("token") },
  }),
  getFirebaseFirestore: () => ({}),
  getFirebaseStorage: () => ({}),
}));
vi.mock("firebase/storage", () => ({
  ref: (_storage: unknown, path: string) => path,
  uploadBytes: mocks.uploadBytes,
  getDownloadURL: mocks.getDownloadURL,
}));
vi.mock("@/lib/booking-actions", () => ({
  createEquipment: mocks.createEquipment,
  createExternalOperatorInvitation: mocks.createExternalOperatorInvitation,
}));

import NewEquipmentPage from "./page";

describe("NewEquipmentPage", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.clearAllMocks();
    mocks.uploadBytes.mockResolvedValue(undefined);
    mocks.getDownloadURL.mockImplementation(async (path: string) => `https://example.test/${path}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows a saving state and opens the new equipment details after saving", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const fetchesComplete = new Promise<void>((resolve) => {
      mocks.fetch.mockImplementation(async (input: string) => {
        if (input === "/api/iot/baanool") {
          return {
            ok: true,
            json: async () => ({
              telemetry: {
                location: { latitude: 12, longitude: 8.5 },
                status: "online",
                powerState: "off",
                acc: "off",
                gsmSignal: "good",
              },
            }),
          };
        }
        resolve();
        return { ok: true, json: async () => ({ display_name: "Kano, Nigeria" }) };
      });
    });
    vi.stubGlobal("fetch", mocks.fetch);

    let resolveCreate!: (result: { equipmentId: string }) => void;
    let markCreateStarted!: () => void;
    const createStarted = new Promise<void>((resolve) => {
      markCreateStarted = resolve;
    });
    mocks.createEquipment.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
          markCreateStarted();
        }),
    );
    vi.stubGlobal(
      "FormData",
      class {
        get(name: string) {
          const values: Record<string, unknown> = {
            image: { size: 1, name: "pump.jpg" },
            ownershipProof: { size: 1, name: "receipt.pdf" },
            name: null,
            type: "Irrigation pump",
            pricePerHectareNgn: "4000",
            specification: "Model X",
            instructions: "",
          };
          return values[name] ?? null;
        }
      },
    );

    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<NewEquipmentPage />));

    const nameInput = container.querySelector<HTMLInputElement>('input[name="name"]');
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!nameInput || !setInputValue) throw new Error("Equipment name input was not rendered.");
    await act(async () => {
      setInputValue.call(nameInput, "Pump one");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const connectButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Connect IoT Device"),
    );
    if (!connectButton) throw new Error("IoT connection button was not rendered.");
    await act(async () => {
      connectButton.click();
      await fetchesComplete;
    });

    const form = container.querySelector("form");
    const saveButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Save equipment"),
    );
    if (!form || !saveButton) throw new Error("Equipment form was not rendered.");

    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await createStarted;
    });

    expect(saveButton.textContent).toContain("Saving equipment");
    expect(saveButton.disabled).toBe(true);
    expect(mocks.createEquipment).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Pump one", iotDeviceName: "Pump one" }),
    );

    await act(async () => resolveCreate({ equipmentId: "equipment-1" }));
    expect(mocks.push).toHaveBeenCalledWith("/owner/equipment/equipment-1");

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("doesNotRenderBaanooConnectFailure", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.fetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({
        error: "Sensitive BAANOO portal detail",
        requestId: "request-123",
        errorCode: "portal_error",
      }),
    });
    vi.stubGlobal("fetch", mocks.fetch);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(<NewEquipmentPage />));

    const nameInput = container.querySelector<HTMLInputElement>('input[name="name"]');
    const setInputValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!nameInput || !setInputValue) throw new Error("Equipment name input was not rendered.");
    await act(async () => {
      setInputValue.call(nameInput, "Pump one");
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const connectButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Connect IoT Device"),
    );
    if (!connectButton) throw new Error("IoT connection button was not rendered.");
    await act(async () => {
      connectButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).not.toContain("Sensitive BAANOO portal detail");
    expect(container.textContent).not.toContain("IoT connection failed");
    expect(container.textContent).toContain("Connect the device to place it on the map.");
    expect(consoleError).toHaveBeenCalledWith(
      "BAANOO IoT connection failed",
      expect.objectContaining({ requestId: "request-123", errorCode: "portal_error" }),
    );

    await act(async () => root.unmount());
    consoleError.mockRestore();
    vi.unstubAllGlobals();
  });
});
