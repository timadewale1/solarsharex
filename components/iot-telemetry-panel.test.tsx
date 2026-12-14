import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IoTTelemetryPanel } from "./iot-telemetry-panel";

describe("IoTTelemetryPanel", () => {
  it("does not expose the connected telemetry provider name", () => {
    const markup = renderToStaticMarkup(
      <IoTTelemetryPanel
        telemetry={{
          location: { latitude: 7.531365, longitude: 8.999344 },
          status: "online",
          statusLabel: "online",
          powerState: "on",
          acc: "Turn on",
          gsmSignal: "Strong",
          batteryPercent: 100,
          observedAt: "2026-12-06T00:00:00.000Z",
          source: "BAANOO IoT portal",
        }}
      />,
    );

    expect(markup).not.toContain("BAANOO");
    expect(markup).toContain("online");
    expect(markup).toContain("100%");
  });

  it("shows a clear fallback when the battery level has not been reported", () => {
    const markup = renderToStaticMarkup(
      <IoTTelemetryPanel
        telemetry={{
          location: { latitude: 7.531365, longitude: 8.999344 },
          status: "unknown",
          statusLabel: "unknown",
          powerState: "unknown",
          acc: "Unknown",
          gsmSignal: "Unknown",
          observedAt: "2026-12-06T00:00:00.000Z",
          source: "BAANOO IoT portal",
        }}
      />,
    );

    expect(markup).toContain("Not reported");
  });
});
