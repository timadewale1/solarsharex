import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  snapshotListener: null as
    | ((snapshot: {
        docs: Array<{ id: string; data: () => { iotConnected: boolean; iotDeviceName: string } }>;
      }) => void)
    | null,
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (
    _auth: unknown,
    listener: (user: { getIdToken: () => Promise<string> }) => void,
  ) => {
    listener({ getIdToken: async () => "firebase-token" });
    return () => {};
  },
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  onSnapshot: (
    _query: unknown,
    listener: (snapshot: {
      docs: Array<{ id: string; data: () => { iotConnected: boolean; iotDeviceName: string } }>;
    }) => void,
  ) => {
    mocks.snapshotListener = listener;
    return () => {};
  },
  query: vi.fn(),
  where: vi.fn(),
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebaseAuth: vi.fn(),
  getFirebaseFirestore: vi.fn(),
}));

vi.mock("@/lib/booking-actions", () => ({
  refreshBaanoolEquipmentTelemetry: vi.fn().mockResolvedValue(undefined),
}));

import { IoTOwnerPoll } from "./iot-owner-poll";

beforeEach(() => {
  mocks.snapshotListener = null;
});

describe("IoTOwnerPoll", () => {
  it("refreshes equipment immediately after the initial equipment snapshot", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          telemetry: {
            location: { latitude: 7.5, longitude: 8.9 },
            status: "online",
            powerState: "off",
            acc: "Turn off",
            gsmSignal: "Strong",
          },
        }),
      })
      .mockResolvedValueOnce({ ok: false, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.createElement("div"));

    await act(async () => {
      root.render(React.createElement(IoTOwnerPoll));
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      mocks.snapshotListener?.({
        docs: [
          {
            id: "pump-1",
            data: () => ({ iotConnected: true, iotDeviceName: "Pump 1" }),
          },
        ],
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/iot/baanool",
      expect.objectContaining({
        body: JSON.stringify({ action: "refresh", equipmentName: "Pump 1" }),
      }),
    );

    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it("logs poll failures without rendering an error", async () => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          error: "Sensitive BAANOO portal detail",
          requestId: "poll-request-1",
          errorCode: "lock_timeout",
        }),
      }),
    );
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(React.createElement(IoTOwnerPoll)));
    await act(async () => {
      mocks.snapshotListener?.({
        docs: [
          {
            id: "pump-1",
            data: () => ({ iotConnected: true, iotDeviceName: "Pump 1" }),
          },
        ],
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.textContent).toBe("");
    expect(consoleError).toHaveBeenCalledWith(
      "BAANOO background refresh failed",
      expect.objectContaining({ requestId: "poll-request-1", errorCode: "lock_timeout" }),
    );

    await act(async () => root.unmount());
    consoleError.mockRestore();
    vi.unstubAllGlobals();
  });
});
