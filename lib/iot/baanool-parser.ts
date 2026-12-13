export type BaanoolTestTelemetry = {
  location: { latitude: number; longitude: number };
  status: "online" | "offline" | "unknown";
  powerState: "on" | "off" | "unknown";
  acc: string;
  gsmSignal: string;
  reportedAt?: string;
};

export function parseBaanoolDeviceText(body: string, deviceName = "Pump 1"): BaanoolTestTelemetry {
  const deviceStart = body.indexOf(`Device name: ${deviceName}`);
  if (deviceStart < 0) throw new Error(`Could not find ${deviceName} in the BAANOO portal.`);
  const panel = body.slice(deviceStart, deviceStart + 3000);
  const locationMatch = panel.match(
    /latitude and longitude\s*[：:]?\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)/i,
  );
  const statusMatch = panel.match(/status\s*[：:]\s*(online|offline|unknown)\b/i);
  const accMatch = panel.match(/\bACC\s*[：:]\s*([^,，\r\n]+)/i);
  const gsmMatch = panel.match(/\bgsm\s*[：:]\s*([^,，\r\n]+)/i);
  const reportMatch = panel.match(/Report Time\s*[：:]\s*([^\r\n]+)/i);
  if (!locationMatch || !statusMatch || !accMatch || !gsmMatch) {
    throw new Error("The BAANOO device panel is missing one or more required telemetry fields.");
  }

  const latitude = Number(locationMatch[1]);
  const longitude = Number(locationMatch[2]);
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error("The BAANOO portal returned invalid coordinates.");
  }

  const acc = accMatch[1].trim();
  const gsmSignal = gsmMatch[1].split(/\bgps\s*[：:]/i)[0].trim();
  const status = statusMatch[1].toLowerCase();
  const accLower = acc.toLowerCase();
  const powerState =
    accLower.includes("turn off") || accLower.includes("off")
      ? "off"
      : accLower.includes("turn on") || accLower.includes("on")
        ? "on"
        : "unknown";
  if (!acc || acc.length > 80 || !gsmSignal || gsmSignal.length > 40) {
    throw new Error("The BAANOO portal returned an invalid ACC or GSM value.");
  }
  if (status !== "online" && status !== "offline" && status !== "unknown") {
    throw new Error("The BAANOO portal returned an invalid device status.");
  }

  return {
    location: { latitude, longitude },
    status,
    powerState,
    acc,
    gsmSignal,
    ...(reportMatch?.[1].trim() ? { reportedAt: reportMatch[1].trim() } : {}),
  };
}
