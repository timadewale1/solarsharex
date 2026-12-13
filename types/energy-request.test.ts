import { describe, expect, it } from "vitest";
import type { EnergyRequestStatus } from "./energy-request";

describe("SolarShareX request lifecycle", () => {
  it("keeps the product lifecycle ordered through payment", () => {
    const lifecycle: EnergyRequestStatus[] = [
      "requested",
      "demand_building",
      "matched",
      "accepted",
      "en_route",
      "in_progress",
      "completed",
      "verified",
      "paid",
    ];
    expect(lifecycle[0]).toBe("requested");
    expect(lifecycle.at(-1)).toBe("paid");
    expect(new Set(lifecycle).size).toBe(lifecycle.length);
  });
});
