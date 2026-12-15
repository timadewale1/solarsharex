export type BaanoolTestTelemetry = {
  location: { latitude: number; longitude: number };
  status: "online" | "offline" | "unknown";
  statusLabel: string;
  powerState: "on" | "off" | "unknown";
  acc: string;
  gsmSignal: string;
  batteryPercent?: number;
  reportedAt?: string;
};

function normalizeDeviceName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/\u00a0/g, " ")
    .replace(/[‐‑‒–—−]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function getBaanoolDeviceNameCandidates(body: string): string[] {
  return Array.from(body.matchAll(/device\s*name\s*[:：]?\s*([^\r\n]+)/gi), (match) =>
    match[1].trim().replace(/\s+/g, " ").slice(0, 100),
  ).slice(0, 5);
}

function findDeviceStart(body: string, deviceName: string): number {
  const expectedName = normalizeDeviceName(deviceName);
  if (!expectedName) return -1;

  for (const match of body.matchAll(/device\s*name\s*[:：]?\s*([^\r\n]+)/gi)) {
    const actualName = normalizeDeviceName(match[1]);
    const suffix = actualName.slice(expectedName.length);
    const suffixBoundary = [" ", "(", "["].includes(suffix[0] ?? "");
    const portalOmitsModelSuffix =
      actualName.length > 0 && expectedName.startsWith(`${actualName}-`);
    if (
      actualName === expectedName ||
      (actualName.startsWith(expectedName) && suffixBoundary) ||
      portalOmitsModelSuffix
    ) {
      return match.index ?? -1;
    }
  }

  return -1;
}

export function hasBaanoolDeviceName(body: string, deviceName: string): boolean {
  return findDeviceStart(body, deviceName) >= 0;
}

export function parseBaanoolDeviceText(body: string, deviceName = "Pump 1"): BaanoolTestTelemetry {
  const deviceStart = findDeviceStart(body, deviceName);
  if (deviceStart < 0) throw new Error(`Could not find ${deviceName} in the BAANOO portal.`);
  const panel = body.slice(deviceStart, deviceStart + 3000);
  const locationMatch = panel.match(
    /latitude and longitude\s*[：:]?\s*(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)/i,
  );
  const statusMatch = panel.match(/status\s*[：:]\s*([^\r\n,，]+)/i);
  const accMatch = panel.match(/\bACC\s*[：:]\s*([^,，\r\n]+)/i);
  const gsmMatch = panel.match(/\bgsm\s*[：:]\s*([^,，\r\n]+)/i);
  const batteryMatch = panel.match(/\bBattery\s*[：:]\s*(-?\d+(?:\.\d+)?)\s*%?(?=\s|[,，]|$)/i);
  const reportMatch = panel.match(/Report Time\s*[：:]\s*([^\r\n]+)/i);
  if (!locationMatch || !statusMatch || !accMatch || !gsmMatch) {
    throw new Error("The BAANOO device panel is missing one or more required telemetry fields.");
  }

  const longitude = Number(locationMatch[1]);
  const latitude = Number(locationMatch[2]);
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
  const rawStatusLabel = statusMatch[1].trim();
  const normalizedStatus = rawStatusLabel.toLowerCase();
  const status =
    normalizedStatus === "still" || normalizedStatus === "online"
      ? "online"
      : /^offline\b/i.test(rawStatusLabel)
        ? "offline"
        : "unknown";
  const statusLabel =
    status === "online" ? "online" : status === "offline" ? rawStatusLabel : "unknown";
  const accLower = acc.toLowerCase();
  const powerState =
    accLower.includes("turn off") || accLower.includes("off")
      ? "off"
      : accLower.includes("turn on") || accLower.includes("on") || /^open\b/i.test(acc)
        ? "on"
        : "unknown";
  if (!acc || acc.length > 80 || !gsmSignal || gsmSignal.length > 40) {
    throw new Error("The BAANOO portal returned an invalid ACC or GSM value.");
  }
  const batteryPercent = batteryMatch ? Number(batteryMatch[1]) : undefined;
  const validBatteryPercent =
    batteryPercent !== undefined &&
    Number.isFinite(batteryPercent) &&
    batteryPercent >= 0 &&
    batteryPercent <= 100
      ? batteryPercent
      : undefined;

  return {
    location: { latitude, longitude },
    status,
    statusLabel,
    powerState,
    acc,
    gsmSignal,
    ...(validBatteryPercent !== undefined ? { batteryPercent: validBatteryPercent } : {}),
    ...(reportMatch?.[1].trim() ? { reportedAt: reportMatch[1].trim() } : {}),
  };
}
