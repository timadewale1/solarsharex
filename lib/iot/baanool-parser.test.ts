import { describe, expect, it } from "vitest";
import { parseBaanoolDeviceText } from "./baanool-parser";

describe("parseBaanoolDeviceText", () => {
  it("matches the requested device when the portal uses alternate name formatting", () => {
    const portalName = "00001NA";
    const text = [
      `Device Name：\u00a0${portalName}\u00a0–\u00a01.2HP`,
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
      "Battery: 100",
    ].join("\n");

    expect(parseBaanoolDeviceText(text, "00001NA - 1.2HP")).toMatchObject({
      location: { latitude: 7.531365, longitude: 8.999344 },
      status: "online",
      batteryPercent: 100,
    });
  });

  it("matches a serial-only portal name when the configured name adds a model suffix", () => {
    const text = [
      "Device name: 00001NA",
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
      "Battery: 100",
    ].join("\n");

    expect(parseBaanoolDeviceText(text, "00001NA - 1.2HP")).toMatchObject({
      location: { latitude: 7.531365, longitude: 8.999344 },
      status: "online",
      batteryPercent: 100,
    });
  });

  it("does not mistake a similarly named device for the requested one", () => {
    const text = [
      "Device name: Pump 10",
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
    ].join("\n");

    expect(() => parseBaanoolDeviceText(text, "Pump 1")).toThrow(
      "Could not find Pump 1 in the BAANOO portal.",
    );
  });

  it("extracts only the requested device's location and state", () => {
    const text = [
      "Device name: Pump 1 (103A/B)",
      "latitude and longitude: 7.531365,8.999344",
      "status: offline",
      "ACC: Turn off (1hours+)，Door: Turn off",
      "gsm: Weak",
      "Report Time: 2026-11-19 14:59:26",
    ].join("\n");

    expect(parseBaanoolDeviceText(text)).toEqual({
      location: { latitude: 7.531365, longitude: 8.999344 },
      status: "offline",
      statusLabel: "offline",
      powerState: "off",
      acc: "Turn off (1hours+)",
      gsmSignal: "Weak",
      reportedAt: "2026-11-19 14:59:26",
    });
  });

  it("maps still to online and extracts a valid battery percentage", () => {
    const text = [
      "Device name: Pump 1",
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
      "Battery: 100",
    ].join("\n");

    expect(parseBaanoolDeviceText(text)).toMatchObject({
      status: "online",
      statusLabel: "online",
      powerState: "on",
      batteryPercent: 100,
    });
  });

  it("preserves the offline duration in the displayed status label", () => {
    const text = [
      "Device name: Pump 1",
      "latitude and longitude: 7.531365,8.999344",
      "status: offline (20hours+)",
      "ACC: Turn off",
      "gsm: Weak",
    ].join("\n");

    expect(parseBaanoolDeviceText(text)).toMatchObject({
      status: "offline",
      statusLabel: "offline (20hours+)",
    });
  });

  it("omits a battery percentage when it is missing or out of range", () => {
    const withoutBattery = [
      "Device name: Pump 1",
      "latitude and longitude: 7.531365,8.999344",
      "status: still",
      "ACC: Turn on",
      "gsm: Strong",
    ].join("\n");
    const outsideRange = `${withoutBattery}\nBattery: 101`;

    expect(parseBaanoolDeviceText(withoutBattery)).not.toHaveProperty("batteryPercent");
    expect(parseBaanoolDeviceText(outsideRange)).not.toHaveProperty("batteryPercent");
  });

  it("fails explicitly when the selected device does not expose all required fields", () => {
    expect(() => parseBaanoolDeviceText("Device name: Pump 1\nstatus: offline")).toThrow(
      "missing one or more required telemetry fields",
    );
  });

  it("does not include the neighboring GPS value in GSM signal", () => {
    const text = [
      "Device name: Pump 1",
      "latitude and longitude: 7.531365,8.999344",
      "status: offline",
      "ACC: Turn off (3hours+)",
      "gsm: Weak gps: Strong",
    ].join("\n");

    expect(parseBaanoolDeviceText(text).gsmSignal).toBe("Weak");
  });

  it("rejects out-of-range coordinates", () => {
    expect(() =>
      parseBaanoolDeviceText(
        "Device name: Pump 1\nlatitude and longitude: 100,0\nstatus: online\nACC: On\ngsm: Strong",
      ),
    ).toThrow("invalid coordinates");
  });
});
