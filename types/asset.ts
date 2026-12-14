export type AssetType = "irrigation" | "thresher" | "mill" | "haulage";
export type AssetPowerState = "on" | "off";
export type AssetOperationalState = "active" | "inactive" | "maintenance";
export type AssetConnectivity = "online" | "offline" | "not_connected";

export interface AssetIoTTelemetry {
  location: { latitude: number; longitude: number };
  status: "online" | "offline" | "unknown";
  statusLabel?: string;
  powerState: "on" | "off" | "unknown";
  acc: string;
  gsmSignal: string;
  batteryPercent?: number;
  observedAt: string;
  reportedAt?: string;
  source: string;
}

/** Optional fields reserve a safe seam for future IoT ingestion; they are absent until a device is paired. */
export interface OperatorAsset {
  assetId: string;
  name: string;
  type: AssetType;
  location: string;
  powerState: AssetPowerState;
  operationalState: AssetOperationalState;
  connectivity: AssetConnectivity;
  lastSeenAt?: string;
  iotTelemetry?: AssetIoTTelemetry;
  telemetry?: {
    batteryPercent?: number;
    runtimeHours?: number;
    flowRateLpm?: number;
    temperatureC?: number;
  };
}
