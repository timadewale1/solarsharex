"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { LocationValue } from "@/types/location";

const EmbeddedMap = dynamic(() => import("@/components/embedded-location-map"), { ssr: false });

export function AdminLocationMap({ value }: Readonly<{ value: LocationValue }>) {
  const [open, setOpen] = useState(false);
  const coordinates =
    value.latitude && value.longitude
      ? `${value.latitude},${value.longitude}`
      : encodeURIComponent(value.label);

  if (!value.label && (!value.latitude || !value.longitude)) return null;

  return (
    <section className="border border-[#c9d8ca] bg-[#eef5ed] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-[#173c2b]">Location</h2>
          <p className="mt-1 text-xs text-[#5e7065]">
            {value.label || `${value.latitude}, ${value.longitude}`}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="border border-[#2d8242] bg-white px-3 py-2 text-xs font-bold text-[#2d8242]"
        >
          {open ? "Close map" : "Open in map"}
        </button>
      </div>
      {open && (
        <div className="mt-4 space-y-3">
          {value.latitude && value.longitude ? (
            <EmbeddedMap value={value} interactive={false} />
          ) : (
            <p className="border border-[#dce6dc] bg-white p-4 text-xs text-[#5e7065]">
              This record has an address but no saved map coordinates. Open the address search
              below.
            </p>
          )}
          <a
            href={`https://www.openstreetmap.org/search?query=${coordinates}`}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-xs font-bold text-[#2d8242]"
          >
            Open full map in a new tab ↗
          </a>
        </div>
      )}
    </section>
  );
}
