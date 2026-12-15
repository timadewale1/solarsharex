"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { collection, doc, onSnapshot, orderBy, query } from "firebase/firestore";
import { OwnerShell } from "@/components/owner-shell";
import { EquipmentImage } from "@/components/equipment-image";
import { PendingActionButton } from "@/components/pending-actions";
import { IoTDeviceReadings } from "@/components/iot-telemetry-panel";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import {
  refreshBaanoolEquipmentTelemetry,
  updateEquipmentPrice,
  updateEquipmentAvailability,
} from "@/lib/booking-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

const EmbeddedLocationMap = dynamic(() => import("@/components/embedded-location-map"), {
  ssr: false,
});
function displayTime(value: any) {
  const date = value?.toDate?.();
  return date ? date.toLocaleString() : "Pending";
}
function timestampMilliseconds(value: any): number | undefined {
  const milliseconds =
    typeof value?.toMillis === "function"
      ? value.toMillis()
      : value instanceof Date
        ? value.getTime()
        : typeof value === "number"
          ? value
          : undefined;
  return typeof milliseconds === "number" && Number.isFinite(milliseconds)
    ? milliseconds
    : undefined;
}
function runtimeSeconds(log: Record<string, any>, now: number) {
  if (log.endedAt) {
    if (typeof log.durationSeconds === "number") return log.durationSeconds;
    if (typeof log.durationMinutes === "number") return log.durationMinutes * 60;
  }
  const startedAt = timestampMilliseconds(log.startedAt);
  return startedAt === undefined ? undefined : Math.max(0, Math.floor((now - startedAt) / 1000));
}
function durationLabel(seconds: number | undefined) {
  if (seconds === undefined) return "Runtime pending";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  if (hours) return `${hours} hr ${minutes} min ${remainder} sec`;
  if (minutes) return `${minutes} min ${remainder} sec`;
  return `${remainder} sec`;
}
export default function LiveEquipmentDetails() {
  const { equipmentId } = useParams<{ equipmentId: string }>();
  const [item, setItem] = useState<Record<string, any> | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState("");
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [priceInput, setPriceInput] = useState("");
  const [priceBusy, setPriceBusy] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [workLogs, setWorkLogs] = useState<any[]>([]);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);
  const [clock, setClock] = useState(Date.now());
  const currentSelectedLog = selectedLog
    ? (workLogs.find((log) => log.id === selectedLog.id) ?? selectedLog)
    : null;
  async function refreshIoT() {
    if (!item?.iotDeviceName) return;
    setRefreshing(true);
    setMsg("");
    try {
      const user = (await import("@/lib/firebase/client")).getFirebaseAuth().currentUser;
      if (!user) throw new Error("Sign in to refresh the IoT device.");
      const token = await user.getIdToken();
      const response = await fetch("/api/iot/baanool", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ action: "refresh", equipmentName: item.iotDeviceName }),
      });
      const data = (await response.json()) as {
        telemetry?: Record<string, unknown>;
        requestId?: string;
        errorCode?: string;
      };
      if (!response.ok || !data.telemetry) {
        console.error("BAANOO IoT refresh failed", {
          ...(data.requestId ? { requestId: data.requestId } : {}),
          errorCode:
            data.errorCode ?? (response.ok ? "missing_telemetry" : `http_${response.status}`),
        });
        return;
      }
      const { latitude, longitude } = data.telemetry.location as {
        latitude: number;
        longitude: number;
      };
      let address = "";
      try {
        const geocode = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
          { headers: { Accept: "application/json" } },
        );
        if (geocode.ok) {
          address = ((await geocode.json()) as { display_name?: string }).display_name || "";
        }
      } catch {
        address = "";
      }
      await refreshBaanoolEquipmentTelemetry(equipmentId, {
        ...data.telemetry,
        locationAddress: address,
      } as Record<string, unknown>);
      setMsg("IoT details refreshed.");
    } catch (error) {
      console.error("IoT refresh failed", {
        errorCode: error instanceof Error ? "client_error" : "unknown_error",
      });
    } finally {
      setRefreshing(false);
    }
  }
  async function toggleAvailability() {
    if (!item) return;
    const next = item.availabilityStatus === "unavailable" ? "available" : "unavailable";
    setAvailabilityBusy(true);
    setMsg("");
    try {
      await updateEquipmentAvailability(equipmentId, next);
      setMsg(`Equipment is now ${next}.`);
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not change availability.");
    } finally {
      setAvailabilityBusy(false);
    }
  }
  async function savePrice() {
    const pricePerHectareNgn = Number(priceInput);
    setPriceBusy(true);
    setMsg("");
    try {
      await updateEquipmentPrice({ equipmentId, pricePerHectareNgn });
      setMsg("Equipment price updated.");
    } catch (error) {
      setMsg(error instanceof Error ? error.message : "Could not update the equipment price.");
    } finally {
      setPriceBusy(false);
    }
  }
  useEffect(() => {
    if (!workLogs.some((log) => !log.endedAt)) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [workLogs]);

  useEffect(() => {
    if (!equipmentId) return;
    const stopEquipment = onSnapshot(
      doc(getFirebaseFirestore(), "equipment", equipmentId),
      (s) => {
        const equipment = s.exists() ? s.data() : null;
        setItem(equipment);
      },
      snapshotErrorHandler(
        'app/owner/equipment/[equipmentId]/page.tsx doc(getFirebaseFirestore(), "equipment", equipmentId)',
      ),
    );
    const stopLogs = onSnapshot(
      query(
        collection(getFirebaseFirestore(), "equipment", equipmentId, "workLogs"),
        orderBy("startedAt", "desc"),
      ),
      (snapshot) => setWorkLogs(snapshot.docs.map((log) => ({ id: log.id, ...log.data() }))),
      snapshotErrorHandler(
        'app/owner/equipment/[equipmentId]/page.tsx query( collection(getFirebaseFirestore(), "equipment", equipmentId, "workLogs"), orderBy("startedAt", "desc"),',
      ),
    );
    return () => {
      stopEquipment();
      stopLogs();
    };
  }, [equipmentId]);
  useEffect(() => {
    if (item && priceInput === "") setPriceInput(String(item.pricePerHectareNgn ?? ""));
  }, [item, priceInput]);
  return (
    <OwnerShell title={item?.name || "Equipment details"}>
      <div className="space-y-5">
        <Link href="/owner/equipment" className="text-xs font-bold text-[#2d8242]">
          ← Back to equipment
        </Link>
        {!item ? (
          <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            Getting equipment details…
          </div>
        ) : (
          <section className="overflow-hidden rounded-xl border border-[#dce6dc] bg-white">
            <div className="h-64">
              <EquipmentImage equipmentId={equipmentId} src={item.imageUrl} alt={item.name} />
            </div>
            <div className="p-6">
              <h2 className="text-2xl font-extrabold">{item.name || item.type || "Equipment"}</h2>
              <p className="mt-1 text-sm text-[#718078]">
                {item.type} · {item.specification}
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Location</p>
                  <p className="mt-2 text-sm font-bold">{item.location || "Pending"}</p>
                  {item.latitude && item.longitude && (
                    <button
                      type="button"
                      onClick={() => setShowMap((open) => !open)}
                      className="mt-3 text-xs font-bold text-[#2d8242]"
                    >
                      {showMap ? "Hide mini map" : "View on mini map"}
                    </button>
                  )}
                </div>
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Equipment status</p>
                  <p className="mt-2 text-sm font-bold capitalize">
                    {item.availabilityStatus || item.status || "available"}
                  </p>
                  <PendingActionButton
                    type="button"
                    disabled={availabilityBusy}
                    onClick={toggleAvailability}
                    pendingLabel="Saving availability…"
                    className="mt-3 rounded-lg border border-[#2d8242] px-3 py-2 text-[11px] font-bold text-[#2d8242] disabled:opacity-50"
                  >
                    {item.availabilityStatus === "unavailable"
                      ? "Mark available"
                      : "Mark unavailable"}
                  </PendingActionButton>
                </div>
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Equipment power</p>
                  <p className="mt-2 text-sm font-bold capitalize">
                    {item.iotTelemetry?.powerState || "unknown"}
                  </p>
                  <IoTDeviceReadings
                    statusLabel={item.iotTelemetry?.statusLabel ?? item.iotTelemetry?.status}
                    batteryPercent={item.iotTelemetry?.batteryPercent}
                  />
                  {item.iotConnected && (
                    <PendingActionButton
                      type="button"
                      disabled={refreshing}
                      onClick={refreshIoT}
                      pendingLabel="Refreshing IoT details…"
                      className="mt-3 rounded-lg border border-[#2d8242] px-3 py-2 text-[11px] font-bold text-[#2d8242] disabled:opacity-50"
                    >
                      Refresh IoT details
                    </PendingActionButton>
                  )}
                </div>
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Usage price per hectare</p>
                  <p className="mt-2 text-sm font-bold">
                    {typeof item.pricePerHectareNgn === "number"
                      ? `NGN ${item.pricePerHectareNgn.toLocaleString("en-NG")}`
                      : "Price not set"}
                  </p>
                  <label className="mt-3 block text-[10px] font-semibold text-[#52675a]">
                    Update price
                    <input
                      type="number"
                      min={4000}
                      max={9000}
                      step={1}
                      value={priceInput}
                      onChange={(event) => setPriceInput(event.target.value)}
                      className="auth-input mt-1"
                      aria-label="New equipment price per hectare in NGN"
                    />
                  </label>
                  <PendingActionButton
                    type="button"
                    disabled={priceBusy}
                    onClick={savePrice}
                    pendingLabel="Saving price…"
                    className="mt-2 rounded-lg border border-[#2d8242] px-3 py-2 text-[11px] font-bold text-[#2d8242] disabled:opacity-50"
                  >
                    Save price
                  </PendingActionButton>
                </div>
              </div>
              {showMap && item.latitude && item.longitude && (
                <div className="mt-4">
                  <EmbeddedLocationMap
                    interactive={false}
                    value={{
                      label: item.location || "",
                      latitude: String(item.latitude),
                      longitude: String(item.longitude),
                    }}
                  />
                </div>
              )}
              {msg && (
                <p role="status" className="mt-3 text-xs font-semibold text-[#718078]">
                  {msg}
                </p>
              )}
              <div className="mt-6 border-t border-[#edf1ed] pt-5">
                <h3 className="font-extrabold">Operating instructions</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#52675a]">
                  {item.instructions || "No instructions added yet."}
                </p>
              </div>
              <div className="mt-6 border-t border-[#edf1ed] pt-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-extrabold">Work log</h3>
                    <p className="mt-1 text-xs text-[#718078]">
                      Separate power sessions with start location and elapsed runtime.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#eef5ed] px-2 py-1 text-[10px] font-bold text-[#28743b]">
                    {workLogs.length} session{workLogs.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-4 space-y-2">
                  {workLogs.map((log) => (
                    <button
                      type="button"
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="flex w-full flex-col gap-2 rounded-lg border border-[#dce6dc] p-4 text-left sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-bold">{displayTime(log.startedAt)}</p>
                        <p className="mt-1 text-xs text-[#718078]">
                          {log.startLocation || "Start location pending"}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs font-bold">
                          {!log.endedAt && "Running · "}
                          {durationLabel(runtimeSeconds(log, clock))}
                        </p>
                        <p className="mt-1 text-[10px] text-[#718078]">
                          {log.isJobSession ? log.serviceType || "Linked job" : "Not for a job"}
                        </p>
                      </div>
                    </button>
                  ))}
                  {!workLogs.length && (
                    <p className="rounded-lg border border-dashed border-[#c9d8ca] p-6 text-center text-xs text-[#718078]">
                      No equipment power sessions recorded yet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
        {currentSelectedLog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#10281e]/40 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Work session details"
          >
            <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">Work session details</h2>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="text-xs font-bold text-[#718078]"
                >
                  Close
                </button>
              </div>
              <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  ["Turned on", displayTime(currentSelectedLog.startedAt)],
                  [
                    "Turned off",
                    currentSelectedLog.endedAt
                      ? displayTime(currentSelectedLog.endedAt)
                      : "Still running",
                  ],
                  ["Runtime", durationLabel(runtimeSeconds(currentSelectedLog, clock))],
                  ["Start location", currentSelectedLog.startLocation || "Pending"],
                  ["End location", currentSelectedLog.endLocation || "Pending"],
                  [
                    "Operator",
                    currentSelectedLog.operatorName ||
                      currentSelectedLog.operatorId ||
                      "Not linked",
                  ],
                  ["Work type", currentSelectedLog.serviceType || "Not linked"],
                  ["Job location", currentSelectedLog.workLocation || "Not linked"],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-[#f1f7ef] p-4">
                    <dt className="text-[10px] uppercase text-[#718078]">{label}</dt>
                    <dd className="mt-2 text-sm font-bold">{value}</dd>
                  </div>
                ))}
              </dl>
              {!currentSelectedLog.isJobSession && (
                <p className="mt-4 rounded-lg bg-[#fff5df] p-3 text-xs font-semibold text-[#8f641a]">
                  This equipment session was not for a scheduled job.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </OwnerShell>
  );
}
