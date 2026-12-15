"use client";
import Link from "next/link";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { OwnerShell } from "@/components/owner-shell";
import { PendingActionButton } from "@/components/pending-actions";
import { createEquipment, createExternalOperatorInvitation } from "@/lib/booking-actions";
import { getFirebaseAuth, getFirebaseFirestore, getFirebaseStorage } from "@/lib/firebase/client";

const EmbeddedLocationMap = dynamic(() => import("@/components/embedded-location-map"), {
  ssr: false,
});
type IoTResult = {
  location: { latitude: number; longitude: number };
  status: "online" | "offline" | "unknown";
  statusLabel: string;
  powerState: "on" | "off" | "unknown";
  acc: string;
  gsmSignal: string;
  batteryPercent?: number;
  reportedAt?: string;
};
export default function NewEquipmentPage() {
  const router = useRouter();
  const [equipmentName, setEquipmentName] = useState("");
  const [iot, setIot] = useState<IoTResult | null>(null);
  const [iotAddress, setIotAddress] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [marketplaceLink, setMarketplaceLink] = useState("");
  type OperatorMode = "owner" | "marketplace" | "external";
  const [operatorMode, setOperatorMode] = useState<OperatorMode>("owner");
  async function connectIoT() {
    const name = equipmentName.trim();
    if (!name) {
      setMsg("Enter the equipment name before connecting the IoT device.");
      return;
    }
    setConnecting(true);
    setMsg("");
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error("Sign in to connect an IoT device.");
      const token = await user.getIdToken();
      const response = await fetch("/api/iot/baanool", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ action: "connect", equipmentName: name }),
      });
      const data = (await response.json()) as {
        telemetry?: IoTResult;
        requestId?: string;
        errorCode?: string;
      };
      if (!response.ok || !data.telemetry) {
        console.error("BAANOO IoT connection failed", {
          ...(data.requestId ? { requestId: data.requestId } : {}),
          errorCode:
            data.errorCode ?? (response.ok ? "missing_telemetry" : `http_${response.status}`),
        });
        setIot(null);
        return;
      }
      setIot(data.telemetry);
      try {
        const { latitude, longitude } = data.telemetry.location;
        const geocode = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
          { headers: { Accept: "application/json" } },
        );
        if (geocode.ok) {
          const address = (await geocode.json()) as { display_name?: string };
          setIotAddress(address.display_name || "");
        }
      } catch {
        setIotAddress("");
      }
      setMsg("IoT device connected.");
    } catch (error) {
      setIot(null);
      console.error("IoT connection failed", {
        errorCode: error instanceof Error ? "client_error" : "unknown_error",
      });
    } finally {
      setConnecting(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const f = new FormData(e.currentTarget);
    setSaving(true);
    setMsg("");
    try {
      if (!iot) throw new Error("Connect an IoT device before saving equipment.");
      const name = equipmentName.trim();
      if (!name) throw new Error("Enter the equipment name before saving.");
      const uid = getFirebaseAuth().currentUser?.uid,
        img = f.get("image") as File,
        proof = f.get("ownershipProof") as File;
      if (!uid || !img?.size || !proof?.size) throw Error();
      const up = async (file: File, name: string) => {
        const r = ref(getFirebaseStorage(), `equipment/${uid}/${Date.now()}-${name}`);
        await uploadBytes(r, file);
        return getDownloadURL(r);
      };
      const imageUrl = await up(img, "image"),
        ownershipProofUrl = await up(proof, "ownership-proof");
      const result = await createEquipment({
        name,
        type: String(f.get("type")),
        pricePerHectareNgn: Number(f.get("pricePerHectareNgn")),
        specification: String(f.get("specification")),
        location: iotAddress
          ? `${iotAddress} (${iot.location.latitude.toFixed(6)}, ${iot.location.longitude.toFixed(6)})`
          : `IoT location (${iot.location.latitude.toFixed(6)}, ${iot.location.longitude.toFixed(6)})`,
        latitude: iot.location.latitude,
        longitude: iot.location.longitude,
        iotDeviceName: name,
        iotConnected: true,
        iotTelemetry: {
          location: iot.location,
          status: iot.status,
          statusLabel: iot.statusLabel,
          powerState: iot.powerState,
          acc: iot.acc,
          gsmSignal: iot.gsmSignal,
          ...(iot.batteryPercent !== undefined ? { batteryPercent: iot.batteryPercent } : {}),
          ...(iot.reportedAt ? { reportedAt: iot.reportedAt } : {}),
          observedAt: new Date().toISOString(),
          source: "BAANOO IoT portal",
        },
        instructions: String(f.get("instructions") || ""),
        imageUrl,
        ownershipProofUrl,
      });
      if (operatorMode === "marketplace") {
        router.push(
          `/owner/operators/marketplace?equipment=${encodeURIComponent(result.equipmentId)}`,
        );
        return;
      }
      if (operatorMode === "external") {
        try {
          const invitation = await createExternalOperatorInvitation({
            equipmentId: result.equipmentId,
            equipmentName: name,
            location: iotAddress || undefined,
          });
          const absoluteUrl = `${window.location.origin}${invitation.inviteUrl}`;
          setInviteUrl(absoluteUrl);
          try {
            await navigator.clipboard.writeText(absoluteUrl);
            setMsg("Equipment saved. Invitation link copied—send it to your operator.");
          } catch {
            setMsg("Equipment saved. Copy the invitation link below and send it to your operator.");
          }
        } catch (error) {
          setMarketplaceLink(
            `/owner/operators/marketplace?equipment=${encodeURIComponent(result.equipmentId)}`,
          );
          setMsg(
            `Equipment saved, but the private invitation could not be created: ${
              error instanceof Error ? error.message : "try again from the operator marketplace"
            }`,
          );
        }
        return;
      }
      router.push(`/owner/equipment/${result.equipmentId}`);
    } catch (error) {
      setMsg(
        error instanceof Error
          ? error.message
          : "Add both the equipment image and ownership proof, then try again.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <OwnerShell title="Add equipment" eyebrow="Equipment registration">
      <div className="mx-auto max-w-3xl">
        <Link href="/owner/equipment" className="text-xs font-bold text-[#2d8242]">
          ← Back
        </Link>
        <div className="mt-4 rounded-xl border border-[#dce6dc] bg-white p-5 sm:p-8">
          <h2 className="text-2xl font-extrabold">Register a new asset</h2>
          <form onSubmit={submit} className="mt-7 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-bold">
                Equipment name
                <input
                  required
                  name="name"
                  value={equipmentName}
                  disabled={Boolean(iot)}
                  onChange={(event) => {
                    setEquipmentName(event.target.value);
                    setIot(null);
                    setIotAddress("");
                  }}
                  className="auth-input disabled:cursor-not-allowed disabled:bg-[#eef1ed]"
                />
                <span className="mt-1.5 block text-[10px] font-normal text-[#718078]">
                  Use the exact equipment name shown on your machine
                </span>
              </label>
              <label className="text-xs font-bold">
                Type
                <select name="type" className="auth-input">
                  <option>Irrigation pump</option>
                  <option>Thresher</option>
                  <option>Mill</option>
                  <option>Haulage vehicle</option>
                </select>
              </label>
            </div>
            <label className="text-xs font-bold">
              Model/specification
              <input required name="specification" className="auth-input" />
            </label>
            <label className="text-xs font-bold">
              Equipment usage price (per hectare, NGN)
              <input
                required
                name="pricePerHectareNgn"
                type="number"
                min={4000}
                max={9000}
                step={1}
                defaultValue={4000}
                className="auth-input"
              />
              <span className="mt-1.5 block text-[10px] font-normal text-[#718078]">
                Choose an amount from NGN 4,000 to NGN 9,000. You can update it later in equipment
                settings.
              </span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold">
                Equipment image
                <input required name="image" type="file" accept="image/*" className="auth-input" />
              </label>
              <label className="text-xs font-bold">
                Proof of ownership
                <input
                  required
                  name="ownershipProof"
                  type="file"
                  accept="image/*,application/pdf"
                  className="auth-input"
                />
                <span className="text-[10px] font-normal text-[#718078]">
                  Receipt, registration document, or ownership photo.
                </span>
              </label>
            </div>
            <section className="space-y-3 rounded-lg border border-[#dce6dc] p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold">Equipment location</p>
                  <p className="mt-1 text-[10px] text-[#718078]">
                    IoT connection is mandatory. Location cannot be entered manually.
                  </p>
                </div>
                <PendingActionButton
                  type="button"
                  disabled={connecting || !equipmentName.trim() || Boolean(iot)}
                  onClick={connectIoT}
                  pendingLabel="Connecting IoT device…"
                  className="rounded-lg bg-[#173c2b] px-4 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-[#28743b] disabled:opacity-100"
                >
                  {iot ? "IoT connected" : "Connect IoT Device"}
                </PendingActionButton>
              </div>
              {iot ? (
                <>
                  <p className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]">
                    <span className="block">
                      Connected: {equipmentName.trim()} · Power {iot.powerState}
                    </span>
                    {iotAddress && <span className="mt-1 block">{iotAddress}</span>}
                    <span className="mt-1 block text-[11px]">
                      {iot.location.latitude.toFixed(6)}, {iot.location.longitude.toFixed(6)}
                    </span>
                  </p>
                  <EmbeddedLocationMap
                    value={{
                      label: `IoT location for ${equipmentName.trim()}`,
                      latitude: String(iot.location.latitude),
                      longitude: String(iot.location.longitude),
                    }}
                    interactive={false}
                  />
                </>
              ) : (
                <div className="rounded-lg border border-dashed border-[#c9d8ca] p-6 text-center text-xs text-[#718078]">
                  Connect the device to place it on the map.
                </div>
              )}
            </section>
            <section className="rounded-lg border border-[#dce6dc] p-4">
              <p className="text-xs font-bold">Equipment operator</p>
              <div className="mt-3 space-y-3">
                {(
                  [
                    ["owner", "I will operate this equipment myself"],
                    ["marketplace", "Find a verified operator on SolarShareX"],
                    ["external", "Invite my own operator"],
                  ] as const
                ).map(([mode, label]) => (
                  <label key={mode} className="flex items-start gap-3 text-xs">
                    <input
                      type="radio"
                      name="operatorMode"
                      checked={operatorMode === mode}
                      onChange={() => setOperatorMode(mode)}
                      className="mt-0.5 h-4 w-4 accent-[#2d8242]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-[10px] text-[#718078]">
                You can change the operator choice later. Marketplace operators are invited after
                equipment registration.
              </p>
            </section>
            <label className="text-xs font-bold">
              Operating instructions
              <textarea name="instructions" className="auth-input min-h-28" />
            </label>
            {msg && (
              <p
                role="status"
                className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
              >
                {msg}
              </p>
            )}
            {inviteUrl && (
              <label className="block text-xs font-bold">
                Private operator invitation link
                <input readOnly value={inviteUrl} className="auth-input mt-2" />
              </label>
            )}
            {marketplaceLink && (
              <Link
                href={marketplaceLink}
                className="inline-block text-xs font-bold text-[#2d8242]"
              >
                Continue to create the operator invitation →
              </Link>
            )}
            <button
              disabled={saving}
              aria-busy={saving}
              className="rounded-lg bg-[#2d8242] px-5 py-3 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-70"
            >
              {saving ? "Saving equipment…" : "Save equipment"}
            </button>
          </form>
        </div>
      </div>
    </OwnerShell>
  );
}
