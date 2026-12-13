import { describe, expect, it } from "vitest";
import { parseBaanoolDeviceText } from "./baanool-parser";

describe("parseBaanoolDeviceText", () => {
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
      powerState: "off",
      acc: "Turn off (1hours+)",
      gsmSignal: "Weak",
      reportedAt: "2026-11-19 14:59:26",
    });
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
