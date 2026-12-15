import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  snapshotListener: null as
    | ((snapshot: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => void)
    | null,
  refreshTelemetry: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (
    _auth: unknown,
    listener: (user: { uid: string; getIdToken: () => Promise<string> }) => void,
  ) => {
    listener({ uid: "owner-1", getIdToken: async () => "firebase-token" });
    return () => {};
  },
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(),
  onSnapshot: (
    _query: unknown,
    listener: (snapshot: {
      docs: Array<{ id: string; data: () => Record<string, unknown> }>;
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
  refreshBaanoolEquipmentTelemetry: mocks.refreshTelemetry,
}));

import { IoTOwnerPoll } from "./iot-owner-poll";

const telemetry = {
  location: { latitude: 7.531361, longitude: 8.999341 },
  status: "online",
  powerState: "on",
  acc: "Open",
  gsmSignal: "Strong",
};

function makeDocument(
  location = "Farm road",
  telemetryLocation: { latitude: unknown; longitude: unknown } = telemetry.location,
): { id: string; data: () => Record<string, unknown> } {
  return {
    id: "pump-1",
    data: () => ({
      iotConnected: true,
      iotDeviceName: "Pump 1",
      location,
      iotTelemetry: { ...telemetry, location: telemetryLocation },
    }),
  };
}

async function mountPoller() {
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(React.createElement(IoTOwnerPoll)));
  return { container, root };
}

async function emitSnapshot(
  documents: Array<{ id: string; data: () => Record<string, unknown> }> = [makeDocument()],
) {
  await act(async () => {
    mocks.snapshotListener?.({ docs: documents });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.snapshotListener = null;
  mocks.refreshTelemetry.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("IoTOwnerPoll", () => {
  it("does not scrape BAANOO when owner equipment snapshots arrive", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const { root } = await mountPoller();

    await emitSnapshot();

    expect(fetchMock).not.toHaveBeenCalledWith("/api/iot/baanool", expect.anything());
    expect(mocks.refreshTelemetry).not.toHaveBeenCalled();

    await act(async () => root.unmount());
  });

  it("geocodes a fallback location once for a new coordinate key", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ display_name: "Farm road, District" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const { root } = await mountPoller();

    await emitSnapshot([makeDocument("IoT location (7.531361, 8.999341)")]);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=7.53136&lon=8.99934",
      expect.objectContaining({ headers: { Accept: "application/json" } }),
    );
    expect(mocks.refreshTelemetry).toHaveBeenCalledWith(
      "pump-1",
      expect.objectContaining({
        ...telemetry,
        location: { latitude: 7.531361, longitude: 8.999341 },
        locationAddress: "Farm road, District",
      }),
    );

    await act(async () => root.unmount());
  });

  it("skips reverse geocoding when telemetry coordinates are invalid", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { root } = await mountPoller();

    await emitSnapshot([
      makeDocument("IoT location (invalid)", {
        latitude: null,
        longitude: 8.999341,
      }),
    ]);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.refreshTelemetry).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("does not repeat geocoding for unchanged or same-bucket coordinates", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ display_name: "Farm road, District" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const { root } = await mountPoller();

    await emitSnapshot([makeDocument("IoT location (7.531361, 8.999341)")]);
    await emitSnapshot([
      makeDocument("IoT location (7.531364, 8.999344)", {
        latitude: 7.531364,
        longitude: 8.999344,
      }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.refreshTelemetry).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
  });

  it("uses the latest telemetry snapshot when a geocode finishes", async () => {
    let finishGeocode!: (response: {
      ok: boolean;
      json: () => Promise<{ display_name: string }>;
    }) => void;
    const geocode = new Promise<{ ok: boolean; json: () => Promise<{ display_name: string }> }>(
      (resolve) => {
        finishGeocode = resolve;
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() => geocode),
    );
    const { root } = await mountPoller();
    const fallbackLocation = "IoT location (7.531361, 8.999341)";
    const makeTelemetryDocument = (powerState: "on" | "off") => ({
      id: "pump-1",
      data: () => ({
        iotConnected: true,
        location: fallbackLocation,
        iotTelemetry: { ...telemetry, powerState, location: telemetry.location },
      }),
    });

    await emitSnapshot([makeTelemetryDocument("on")]);
    await emitSnapshot([makeTelemetryDocument("off")]);
    finishGeocode({
      ok: true,
      json: async () => ({ display_name: "Farm road, District" }),
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.refreshTelemetry).toHaveBeenCalledWith(
      "pump-1",
      expect.objectContaining({ powerState: "off", locationAddress: "Farm road, District" }),
    );
    await act(async () => root.unmount());
  });

  it("retries a failed geocode only after fifteen minutes", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ display_name: "Farm road, District" }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const { root } = await mountPoller();
    const fallbackDocument = makeDocument("IoT location (7.531361, 8.999341)");

    await emitSnapshot([fallbackDocument]);
    await emitSnapshot([fallbackDocument]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 15 * 60 * 1000);
    await emitSnapshot([fallbackDocument]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mocks.refreshTelemetry).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it("does not persist a geocode result after the owner listener unmounts", async () => {
    let finishGeocode!: (response: {
      ok: boolean;
      json: () => Promise<{ display_name: string }>;
    }) => void;
    const geocode = new Promise<{ ok: boolean; json: () => Promise<{ display_name: string }> }>(
      (resolve) => {
        finishGeocode = resolve;
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(() => geocode),
    );
    const { root } = await mountPoller();

    await emitSnapshot([makeDocument("IoT location (7.531361, 8.999341)")]);
    await act(async () => root.unmount());
    finishGeocode({
      ok: true,
      json: async () => ({ display_name: "Farm road, District" }),
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.refreshTelemetry).not.toHaveBeenCalled();
  });
});
