"use client";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import type { LocationValue } from "@/types/location";
import { useEffect, useRef, useState } from "react";
import { PendingActionButton } from "@/components/pending-actions";

const icon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
function PickerEvents({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) });
  return null;
}
function SearchMap({
  initial,
  onPick,
}: {
  initial: string;
  onPick: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const [query, setQuery] = useState(initial);
  async function search() {
    if (!query.trim()) return;
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`,
      { headers: { Accept: "application/json" } },
    );
    const results = (await response.json()) as Array<{ lat: string; lon: string }>;
    if (results[0]) {
      const lat = Number(results[0].lat);
      const lng = Number(results[0].lon);
      map.setView([lat, lng], 15);
      onPick(lat, lng);
    }
  }
  return (
    <div className="absolute left-3 right-3 top-3 z-[1000] flex gap-2">
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search address, village, or landmark"
        className="min-w-0 flex-1 rounded-lg border border-[#dce6dc] bg-white px-3 py-2 text-xs shadow"
      />
      <PendingActionButton
        type="button"
        onClick={search}
        pendingLabel="Searching location…"
        className="rounded-lg bg-[#173c2b] px-3 py-2 text-xs font-bold text-white shadow"
      >
        Search
      </PendingActionButton>
    </div>
  );
}
export default function EmbeddedLocationMap({
  value,
  onChange,
  interactive = true,
}: Readonly<{
  value: LocationValue;
  onChange?: (value: LocationValue) => void;
  interactive?: boolean;
}>) {
  const latestValue = useRef(value);
  useEffect(() => {
    latestValue.current = value;
  }, [value]);

  const fallback: [number, number] = [11.9914, 8.5266];
  const position: [number, number] =
    value.latitude && value.longitude
      ? [Number(value.latitude), Number(value.longitude)]
      : fallback;
  async function pick(lat: number, lng: number) {
    if (!onChange) return;

    const nextBase = {
      ...latestValue.current,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
    };

    onChange(nextBase);

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } },
      );
      const data = (await response.json()) as { display_name?: string };
      if (data.display_name) {
        onChange({
          ...nextBase,
          label: data.display_name,
        });
      } else if (!nextBase.label.trim()) {
        onChange({
          ...nextBase,
          label: `Selected point (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        });
      }
    } catch {
      if (!nextBase.label.trim()) {
        onChange({
          ...nextBase,
          label: `Selected point (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        });
      }
    }
  }
  return (
    <div className="overflow-hidden rounded-lg border border-[#dce6dc]">
      <MapContainer
        center={position}
        zoom={13}
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        keyboard={interactive}
        className="h-72 w-full"
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {interactive && <SearchMap initial={value.label} onPick={pick} />}
        {interactive && <PickerEvents onPick={pick} />}
        {value.latitude && value.longitude && (
          <Marker position={[Number(value.latitude), Number(value.longitude)]} icon={icon} />
        )}
      </MapContainer>
    </div>
  );
}
