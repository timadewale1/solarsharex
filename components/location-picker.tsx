"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import type { LocationValue } from "@/types/location";
const EmbeddedMap = dynamic(() => import("@/components/embedded-location-map"), { ssr: false });
export type { LocationValue };
export function LocationPicker({
  value,
  onChange,
  label = "Location",
}: {
  value: LocationValue;
  onChange?: (v: LocationValue) => void;
  label?: string;
}) {
  const [local, setLocal] = useState(value);
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(Boolean(value.latitude && value.longitude));
  const current = onChange ? value : local;
  const update = (v: LocationValue) => {
    setLocal(v);
    onChange?.(v);
    setConfirmed(false);
  };
  const gps = () =>
    navigator.geolocation?.getCurrentPosition((p) => {
      update({
        ...current,
        latitude: p.coords.latitude.toFixed(6),
        longitude: p.coords.longitude.toFixed(6),
      });
      setOpen(true);
    });
  return (
    <div className="rounded-lg border border-[#dce6dc] p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 text-xs font-bold">
          {label}
          <input
            required
            value={current.label}
            onChange={(e) => update({ ...current, label: e.target.value })}
            className="mt-2 w-full rounded-lg border border-[#dce6dc] p-3 text-sm font-normal"
            placeholder="Address, village, landmark, or farm description"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={gps}
            className="rounded-lg border border-[#2d8242] px-3 py-2 text-xs font-bold text-[#2d8242]"
          >
            Use my location
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-lg bg-[#173c2b] px-3 py-2 text-xs font-bold text-white"
          >
            Choose on map
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4">
          <EmbeddedMap value={current} onChange={update} />
          <div className="mt-3 flex justify-between gap-2">
            <p className="text-[11px] text-[#718078]">Tap the map to move the pin, then confirm.</p>
            <button
              type="button"
              disabled={!current.latitude}
              onClick={() => {
                setConfirmed(true);
                setOpen(false);
              }}
              className="rounded-lg bg-[#2d8242] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              Confirm location
            </button>
          </div>
        </div>
      )}
      {confirmed && (
        <p className="mt-3 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]">
          Location confirmed: {current.label || "Selected map point"}
        </p>
      )}
      <p className="mt-3 text-[10px] text-[#718078]">
        Type an address to continue. If you choose a point on the map, confirm that location before
        submitting.
      </p>
    </div>
  );
}
