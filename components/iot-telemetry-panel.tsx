import React from "react";
import type { AssetIoTTelemetry } from "@/types/asset";

export function IoTTelemetryPanel({
  telemetry,
  isTestAsset = false,
  compact = false,
  address,
}: {
  telemetry?: AssetIoTTelemetry;
  isTestAsset?: boolean;
  compact?: boolean;
  address?: string;
}) {
  if (!telemetry) {
    if (!isTestAsset) return null;
    return (
      <section className="mt-6 rounded-xl border border-dashed border-[#c9d8ca] bg-[#f6f8f4] p-5">
        <h3 className="font-extrabold">IoT device data</h3>
        <p className="mt-2 text-sm text-[#718078]">No equipment readings have been synced yet.</p>
        <span className="mt-3 inline-block rounded-full bg-[#fff5df] px-2 py-1 text-[10px] font-bold text-[#8f641a]">
          TEST ASSET
        </span>
      </section>
    );
  }

  const coordinates = `${telemetry.location.latitude.toFixed(6)}, ${telemetry.location.longitude.toFixed(6)}`;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`;
  return (
    <section className="mt-6 rounded-xl border border-[#dce6dc] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-extrabold">IoT device data</h3>
          <p className="mt-1 text-xs text-[#718078]">Last reported equipment data</p>
        </div>
        {isTestAsset && (
          <span className="rounded-full bg-[#fff5df] px-2 py-1 text-[10px] font-bold text-[#8f641a]">
            TEST ASSET
          </span>
        )}
      </div>
      <dl
        className={`mt-4 grid gap-3 ${compact ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-5"}`}
      >
        <div className="rounded-lg bg-[#f1f7ef] p-4">
          <dt className="text-[10px] uppercase text-[#718078]">Location</dt>
          {address && <dd className="mt-1 text-xs leading-5">{address}</dd>}
          <dd className="mt-2 text-sm font-bold">{coordinates}</dd>
          <a
            href={mapUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-xs font-bold text-[#2d8242]"
          >
            View map
          </a>
        </div>
        <div className="rounded-lg bg-[#f1f7ef] p-4">
          <dt className="text-[10px] uppercase text-[#718078]">IoT status</dt>
          <dd className="mt-2 text-sm font-bold capitalize">{telemetry.status}</dd>
        </div>
        <div className="rounded-lg bg-[#f1f7ef] p-4">
          <dt className="text-[10px] uppercase text-[#718078]">Equipment power</dt>
          <dd className="mt-2 text-sm font-bold capitalize">{telemetry.powerState ?? "unknown"}</dd>
        </div>
        {!compact && (
          <>
            <div className="rounded-lg bg-[#f1f7ef] p-4">
              <dt className="text-[10px] uppercase text-[#718078]">ACC</dt>
              <dd className="mt-2 text-sm font-bold">{telemetry.acc}</dd>
            </div>
            <div className="rounded-lg bg-[#f1f7ef] p-4">
              <dt className="text-[10px] uppercase text-[#718078]">GSM signal</dt>
              <dd className="mt-2 text-sm font-bold">{telemetry.gsmSignal}</dd>
            </div>
          </>
        )}
      </dl>
      <p className="mt-3 text-xs text-[#718078]">
        {telemetry.reportedAt
          ? `Device report time: ${telemetry.reportedAt}`
          : `Synced: ${new Date(telemetry.observedAt).toLocaleString()}`}
      </p>
    </section>
  );
}
