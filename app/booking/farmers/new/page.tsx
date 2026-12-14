"use client";
import Link from "next/link";
import { useState } from "react";
import { BookingShell } from "@/components/booking-shell";
import { LocationPicker, type LocationValue } from "@/components/location-picker";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { createFarmerProfile } from "@/lib/booking-actions";
export default function NewFarmer() {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    community: "",
    farmLocation: "",
    farmSize: "",
    notes: "",
  });
  const [location, setLocation] = useState<LocationValue>({
    label: "",
    latitude: "",
    longitude: "",
  });
  const [status, setStatus] = useState("");
  const update = (key: string, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  async function save() {
    setStatus("Saving farmer…");
    try {
      await createFarmerProfile({
        ...form,
        farmLocation: location.label,
        latitude: location.latitude,
        longitude: location.longitude,
      });
      setStatus("Farmer saved successfully. You can use this record for a new request.");
    } catch {
      setStatus("We couldn’t save this farmer right now. Check your connection and try again.");
    }
  }
  return (
    <BookingShell title="Add new farmer">
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Farmer intake</p>
          <h2 className="mt-1 text-2xl font-extrabold">Create a farmer record</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Capture the details once so future requests can be created faster.
          </p>
        </div>
        <PendingForm
          onSubmit={() => save()}
          className="space-y-5 rounded-xl border border-[#dce6dc] bg-white p-5 sm:p-7"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["name", "Farmer name", "Full name"],
              ["phone", "Phone number", "080..."],
              ["community", "Community", "Village or community"],
              ["farmSize", "Farm size", "e.g. 3 hectares"],
            ].map(([key, label, placeholder]) => (
              <label className="text-xs font-bold" key={key}>
                {label}
                <input
                  required={key !== "farmSize"}
                  value={form[key as keyof typeof form]}
                  onChange={(e) => update(key, e.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#dce6dc] p-3 text-sm font-normal"
                  placeholder={placeholder}
                />
              </label>
            ))}
          </div>
          <LocationPicker
            value={location}
            onChange={(next) => {
              setLocation(next);
              update("farmLocation", next.label);
            }}
            label="Farm location"
          />
          <label className="block text-xs font-bold">
            Notes
            <textarea
              value={form.notes}
              onChange={(e) => update("notes", e.target.value)}
              className="mt-2 min-h-20 w-full rounded-lg border border-[#dce6dc] p-3 text-sm font-normal"
              placeholder="Access notes, preferred contact method, or crop details"
            />
          </label>
          {status && (
            <p
              role="status"
              className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {status}
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Link
              href="/booking/farmers"
              className="rounded-lg border border-[#dce6dc] px-4 py-3 text-center text-xs font-bold"
            >
              Cancel
            </Link>
            <PendingSubmitButton
              pendingLabel="Saving farmer…"
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Save farmer
            </PendingSubmitButton>
          </div>
        </PendingForm>
      </div>
    </BookingShell>
  );
}
