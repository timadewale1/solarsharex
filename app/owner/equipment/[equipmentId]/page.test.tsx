import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refreshTelemetry: vi.fn(),
  updatePrice: vi.fn(),
  updateAvailability: vi.fn(),
  getIdToken: vi.fn().mockResolvedValue("firebase-token"),
  snapshotListeners: [] as Array<(snapshot: any) => void>,
}));

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({ useParams: () => ({ equipmentId: "pump-1" }) }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  onSnapshot: (_query: unknown, listener: (snapshot: any) => void) => {
    mocks.snapshotListeners.push(listener);
    return () => {};
  },
}));
vi.mock("@/components/owner-shell", () => ({
  OwnerShell: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/components/equipment-image", () => ({
  EquipmentImage: () => null,
}));
vi.mock("@/components/iot-telemetry-panel", () => ({
  IoTDeviceReadings: () => null,
}));
vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: mocks.getIdToken },
  }),
  getFirebaseFirestore: () => ({}),
}));
vi.mock("@/lib/booking-actions", () => ({
  refreshBaanoolEquipmentTelemetry: mocks.refreshTelemetry,
  updateEquipmentPrice: mocks.updatePrice,
  updateEquipmentAvailability: mocks.updateAvailability,
}));

import LiveEquipmentDetails from "./page";

describe("LiveEquipmentDetails IoT refresh", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mocks.snapshotListeners = [];
    mocks.getIdToken.mockReset().mockResolvedValue("firebase-token");
    mocks.refreshTelemetry.mockReset().mockResolvedValue(undefined);
  });

  it("doesNotRenderIoTManualRefreshFailure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          error: "Sensitive BAANOO portal detail",
          requestId: "request-456",
          errorCode: "lock_timeout",
          retryable: true,
        }),
      }),
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<LiveEquipmentDetails />));
    await act(async () => {
      mocks.snapshotListeners[0]({
        exists: () => true,
        data: () => ({
          name: "Pump 1",
          type: "Irrigation pump",
          iotConnected: true,
          iotDeviceName: "Pump 1",
          iotTelemetry: { status: "online", powerState: "on" },
        }),
      });
      mocks.snapshotListeners[1]({ docs: [] });
    });

    const refreshButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Refresh IoT details"),
    );
    if (!refreshButton) throw new Error("IoT refresh button was not rendered.");

    await act(async () => {
      refreshButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).not.toContain("Sensitive BAANOO portal detail");
    expect(container.textContent).not.toContain("Could not refresh the IoT device");
    expect(container.textContent).not.toContain("IoT details refreshed.");
    expect(refreshButton.textContent).toContain("Refresh IoT details");
    expect(mocks.refreshTelemetry).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(
      "BAANOO IoT refresh failed",
      expect.objectContaining({ requestId: "request-456", errorCode: "lock_timeout" }),
    );

    await act(async () => root.unmount());
    consoleError.mockRestore();
    vi.unstubAllGlobals();
  });
});
