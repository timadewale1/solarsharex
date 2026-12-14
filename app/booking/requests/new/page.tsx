"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { BookingShell } from "@/components/booking-shell";
import { LocationPicker, type LocationValue } from "@/components/location-picker";
import {
  PendingActionButton,
  PendingForm,
  PendingSubmitButton,
} from "@/components/pending-actions";
import { createServiceRequest, getServicePriceQuote } from "@/lib/booking-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
type FarmerOption = { id: string; name?: string; community?: string };
type PriceQuote = {
  quoteId: string;
  equipmentCount: number;
  minimumTotalKobo: number;
  maximumTotalKobo: number;
  expiresAtMs: number;
};
const formatNgn = (amountKobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amountKobo / 100);
export default function NewRequest() {
  const [location, setLocation] = useState<LocationValue>({
    label: "",
    latitude: "",
    longitude: "",
  });
  const [status, setStatus] = useState("");
  const [farmer, setFarmer] = useState("");
  const [farmers, setFarmers] = useState<FarmerOption[]>([]);
  const [farmersLoading, setFarmersLoading] = useState(true);
  const [serviceType, setServiceType] = useState("irrigation");
  const [hectares, setHectares] = useState("1");
  const [priceQuote, setPriceQuote] = useState<PriceQuote | null>(null);
  const [gettingPrice, setGettingPrice] = useState(false);
  useEffect(() => {
    const requestedFarmerId = new URLSearchParams(window.location.search).get("farmerId") || "";
    if (requestedFarmerId) setFarmer(requestedFarmerId);
    let stopFarmers: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopFarmers?.();
      if (!user) {
        setFarmers([]);
        setFarmersLoading(false);
        return;
      }
      setFarmersLoading(true);
      stopFarmers = onSnapshot(
        query(
          collection(getFirebaseFirestore(), "farmers"),
          where("bookingAgentId", "==", user.uid),
        ),
        (snapshot) => {
          const farmerRows = snapshot.docs.map((farmerDoc) => ({
            id: farmerDoc.id,
            ...farmerDoc.data(),
          }));
          setFarmers(farmerRows);
          setFarmer((current) =>
            farmerRows.some((item) => item.id === current)
              ? current
              : farmerRows.some((item) => item.id === requestedFarmerId)
                ? requestedFarmerId
                : "",
          );
          setFarmersLoading(false);
        },
        (error) => {
          console.error("Could not load booking-agent farmers", error);
          setStatus(
            "Your farmer records could not be loaded. You can still save an unlinked request.",
          );
          setFarmersLoading(false);
        },
      );
    });
    return () => {
      stopAuth();
      stopFarmers?.();
    };
  }, []);
  async function getPrice() {
    setGettingPrice(true);
    setStatus("");
    setPriceQuote(null);
    try {
      if (!location.latitude || !location.longitude)
        throw new Error("Choose the farm location before getting a price.");
      const quote = await getServicePriceQuote({
        serviceType,
        hectares: Number(hectares),
        latitude: Number(location.latitude),
        longitude: Number(location.longitude),
      });
      setPriceQuote(quote);
      setStatus("Price estimate ready. It is valid for five minutes.");
    } catch (error) {
      console.error("Price estimate failed", error);
      setStatus(
        error instanceof Error ? error.message : mapFirebaseErrorMessage(error, "callable"),
      );
    } finally {
      setGettingPrice(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const dispatchMode = String(data.get("dispatchMode"));
    if (dispatchMode !== "draft" && !priceQuote) {
      setStatus("Get a price estimate before broadcasting this request.");
      return;
    }
    setStatus("Saving request…");
    try {
      const result = await createServiceRequest({
        ...(farmer ? { farmerId: farmer } : {}),
        serviceType,
        hectares: Number(hectares),
        farmOrPlot: `${hectares} hectares`,
        location: String(data.get("location")),
        requestedDate: String(data.get("requestedDate")),
        notes: String(data.get("notes")),
        latitude: location.latitude,
        longitude: location.longitude,
        dispatchMode,
        ...(priceQuote ? { priceQuoteId: priceQuote.quoteId } : {}),
      });
      setStatus(
        result.status === "broadcast"
          ? "Your request has been sent to nearby equipment owners."
          : "Your request has been saved as a draft.",
      );
    } catch (error) {
      console.error("Request creation failed", error);
      setStatus(mapFirebaseErrorMessage(error, "callable"));
    }
  }
  return (
    <BookingShell title="Create farmer request">
      <div className="mx-auto max-w-3xl">
        <h2 className="text-2xl font-extrabold">Capture the farmer’s request</h2>
        <p className="mt-1 text-sm text-[#718078]">
          Create a request, then broadcast it now or save it for grouping.
        </p>
        <PendingForm
          onSubmit={submit}
          className="mt-5 space-y-5 rounded-xl border border-[#dce6dc] bg-white p-5 sm:p-7"
        >
          <label className="block text-xs font-bold">
            Farmer
            <select
              name="farmerId"
              value={farmer}
              onChange={(e) => setFarmer(e.target.value)}
              className="mt-2 w-full rounded-lg border p-3 text-sm"
            >
              <option value="">No linked farmer</option>
              {farmers.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name || "Farmer"}
                  {item.community ? ` · ${item.community}` : ""}
                </option>
              ))}
            </select>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-[10px] font-normal text-[#718078]">
                {farmersLoading
                  ? "Getting your farmer list…"
                  : `${farmers.length} farmers available`}
              </p>
              <Link href="/booking/farmers/new" className="text-[10px] font-bold text-[#28743b]">
                Add farmer
              </Link>
            </div>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-bold">
              Service
              <select
                name="serviceType"
                value={serviceType}
                onChange={(event) => {
                  setServiceType(event.target.value);
                  setPriceQuote(null);
                  setStatus("");
                }}
                className="mt-2 w-full rounded-lg border bg-white p-3 text-sm"
              >
                <option value="irrigation">Irrigation</option>
                <option value="threshing">Threshing</option>
                <option value="milling">Milling</option>
                <option value="haulage">Haulage</option>
              </select>
            </label>
            <label className="text-xs font-bold">
              Farm size
              <input
                name="farmSize"
                required
                type="number"
                min={0.25}
                step={0.25}
                value={hectares}
                onChange={(event) => {
                  setHectares(event.target.value);
                  setPriceQuote(null);
                  setStatus("");
                }}
                className="mt-2 w-full rounded-lg border p-3 text-sm"
              />
              <span className="mt-1 block text-[10px] font-normal text-[#718078]">
                Enter hectares in quarter-hectare increments (for example 0.25, 0.5, or 1).
              </span>
            </label>
          </div>
          <LocationPicker
            value={location}
            onChange={(value) => {
              setLocation(value);
              setPriceQuote(null);
              setStatus("");
            }}
            label="Farm location"
          />
          <input type="hidden" name="location" value={location.label} />
          <section className="rounded-lg border border-[#dce6dc] bg-[#f6f8f4] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-extrabold">Estimate the service price</h3>
                <p className="mt-1 text-[10px] text-[#718078]">
                  Based on available equipment near the farm location.
                </p>
              </div>
              <PendingActionButton
                type="button"
                disabled={gettingPrice}
                onClick={getPrice}
                pendingLabel="Checking nearby equipment…"
                className="rounded-lg border border-[#2d8242] px-4 py-2 text-xs font-bold text-[#2d8242] disabled:opacity-50"
              >
                Get price
              </PendingActionButton>
            </div>
            {priceQuote && (
              <div className="mt-3 rounded-lg bg-white p-3">
                <p className="text-xs font-bold">
                  Estimated total: {formatNgn(priceQuote.minimumTotalKobo)} –{" "}
                  {formatNgn(priceQuote.maximumTotalKobo)}
                </p>
                <p className="mt-1 text-[10px] text-[#718078]">
                  From {priceQuote.equipmentCount} nearby option
                  {priceQuote.equipmentCount === 1 ? "" : "s"}. Final price is confirmed when an
                  owner accepts the request.
                </p>
              </div>
            )}
          </section>
          <label className="block text-xs font-bold">
            Preferred date
            <input
              name="requestedDate"
              type="date"
              required
              className="mt-2 w-full rounded-lg border p-3 text-sm"
            />
          </label>
          <label className="block text-xs font-bold">
            Notes
            <textarea name="notes" className="mt-2 min-h-24 w-full rounded-lg border p-3 text-sm" />
          </label>
          <div className="rounded-lg bg-[#f6f8f4] p-4">
            <p className="text-xs font-extrabold">After saving</p>
            <label className="mt-3 block text-xs">
              <input
                type="radio"
                name="dispatchMode"
                value="broadcast"
                defaultChecked
                className="mr-2"
              />
              Broadcast request now
            </label>
            <label className="mt-3 block text-xs">
              <input type="radio" name="dispatchMode" value="draft" className="mr-2" />
              Save request for grouping
            </label>
          </div>
          {status && (
            <p
              role="status"
              className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {status}
            </p>
          )}
          <PendingSubmitButton
            pendingLabel="Saving request…"
            className="w-full rounded-lg bg-[#2d8242] p-3 text-xs font-bold text-white"
          >
            {priceQuote ? "Continue with request" : "Save request"}
          </PendingSubmitButton>
        </PendingForm>
      </div>
    </BookingShell>
  );
}
