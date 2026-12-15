"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { AdminLocationMap } from "@/components/admin-location-map";
import { EquipmentImage } from "@/components/equipment-image";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { useAdminCollection } from "@/components/use-admin-collection";
import { getDemoEquipment } from "@/lib/admin-demo-data";
import { demoAgreements, demoRequests, demoUsers } from "@/lib/admin-demo-data";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function AdminEquipmentDetails() {
  const { equipmentId } = useParams<{ equipmentId: string }>();
  const { demoMode } = useAdminDemo();
  const [e, setE] = useState<any>(null);
  const users = useAdminCollection("users", demoUsers);
  const requests = useAdminCollection("serviceRequests", demoRequests);
  const agreements = useAdminCollection("assignmentAgreements", demoAgreements);
  useEffect(() => {
    if (demoMode) {
      setE(getDemoEquipment(equipmentId));
      return;
    }
    setE(null);
    return onSnapshot(
      doc(getFirebaseFirestore(), "equipment", equipmentId),
      (s) => setE(s.exists() ? { id: s.id, ...s.data() } : null),
      snapshotErrorHandler(
        'app/admin/equipment/[equipmentId]/page.tsx doc(getFirebaseFirestore(), "equipment", equipmentId)',
      ),
    );
  }, [demoMode, equipmentId]);
  if (!e)
    return (
      <AppShell>
        <main className="py-8">
          <p className="text-sm text-[var(--muted)]">Equipment not found or still loading.</p>
        </main>
      </AppShell>
    );
  const owner = users.find((user) => user.id === e.ownerId);
  const operator = users.find((user) => user.id === e.operatorId);
  const equipmentRequests = requests.filter((request) => request.equipmentId === e.id);
  const completedJobs = equipmentRequests.filter((request) =>
    ["completed", "verified", "paid"].includes(request.status),
  );
  const maintenanceRequests = equipmentRequests.filter((request) =>
    String(request.serviceType || "")
      .toLowerCase()
      .includes("maintenance"),
  );
  const equipmentAgreements = agreements.filter((agreement) => agreement.equipmentId === e.id);
  return (
    <AppShell>
      <main className="mx-auto max-w-4xl space-y-5 py-6">
        <AdminBackButton fallback="/admin/equipment" />
        <section className="border border-[var(--line)] bg-white p-6">
          <p className="text-xs uppercase text-[var(--muted)]">Equipment record</p>
          <h1 className="mt-2 text-2xl font-extrabold">{e.name || e.id}</h1>
          <p className="mt-1 capitalize text-sm text-[var(--muted)]">
            {e.type || e.category || "Equipment"} · {e.status || "unknown"}
          </p>
          {e.imageUrl && (
            <div className="mt-5 aspect-[16/7] w-full overflow-hidden">
              <EquipmentImage src={e.imageUrl} alt={`${e.name || "Equipment"} asset`} />
            </div>
          )}
          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["Equipment ID", e.id],
              ["Category / service", e.type || e.category],
              ["Model / specification", e.specification],
              ["IoT state", e.iotStatus || "Not paired"],
              ["Power state", e.powerStatus || "Unknown"],
              ["BAANOO device", e.iotDeviceName || "Not connected"],
              ["IoT power", e.iotTelemetry?.powerState || "Unknown"],
              ["IoT ACC", e.iotTelemetry?.acc || "Not reported"],
              ["IoT GSM", e.iotTelemetry?.gsmSignal || "Not reported"],
              ["Registered", e.createdAt?.toDate ? e.createdAt.toDate().toLocaleString() : "—"],
            ].map(([l, v]) => (
              <div className="rounded-lg bg-[#f6f8f4] p-4" key={l}>
                <p className="text-[10px] uppercase text-[var(--muted)]">{l}</p>
                <p className="mt-2 text-sm font-bold">{v || "—"}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              ["Owner", e.ownerId, owner?.fullName || owner?.displayName],
              ["Operator", e.operatorId, operator?.fullName || operator?.displayName],
            ].map(([label, id, name]) => (
              <div className="border border-[#c9d8ca] bg-[#eef5ed] p-4" key={label}>
                <p className="text-[10px] uppercase text-[var(--muted)]">{label}</p>
                {id ? (
                  <Link
                    href={`/admin/users/${id}`}
                    className="mt-2 block text-sm font-bold text-[var(--brand)]"
                  >
                    {name || id}
                  </Link>
                ) : (
                  <p className="mt-2 text-sm text-[var(--muted)]">Unassigned</p>
                )}
              </div>
            ))}
          </div>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <div className="border border-[var(--line)] p-4">
              <p className="text-xs font-bold">Operating instructions</p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {e.instructions || e.operatingInstructions || "Not provided"}
              </p>
            </div>
            <div className="border border-[var(--line)] p-4">
              <p className="text-xs font-bold">Ownership proof</p>
              {e.ownershipProofUrl ? (
                <a
                  href={e.ownershipProofUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-bold text-[var(--brand)]"
                >
                  Open document ↗
                </a>
              ) : (
                <p className="mt-2 text-sm text-[var(--muted)]">Not submitted</p>
              )}
            </div>
          </div>
        </section>
        <AdminLocationMap
          value={{
            label: e.location || "",
            latitude: String(e.latitude ?? ""),
            longitude: String(e.longitude ?? ""),
          }}
        />
        <section className="grid gap-5 lg:grid-cols-3">
          {[
            { label: "Maintenance history", entries: maintenanceRequests },
            { label: "Completed jobs", entries: completedJobs },
          ].map(({ label, entries }) => (
            <div className="border border-[var(--line)] bg-white p-5" key={label}>
              <h2 className="font-extrabold">{label}</h2>
              <div className="mt-3 space-y-2">
                {entries.map((request) => (
                  <Link
                    href={`/admin/requests/${request.id}`}
                    key={request.id}
                    className="block bg-[#eef5ed] p-3 text-xs"
                  >
                    <span className="font-bold">{request.id}</span>
                    <span className="mt-1 block text-[var(--muted)]">
                      {request.serviceType} · {String(request.status).replaceAll("_", " ")}
                    </span>
                  </Link>
                ))}
                {!entries.length && (
                  <p className="py-3 text-sm text-[var(--muted)]">No records are linked yet.</p>
                )}
              </div>
            </div>
          ))}
          <div className="border border-[var(--line)] bg-white p-5">
            <h2 className="font-extrabold">Assignment agreements</h2>
            <div className="mt-3 space-y-2">
              {equipmentAgreements.map((agreement) => (
                <Link
                  href={`/admin/agreements/${agreement.id}`}
                  key={agreement.id}
                  className="block bg-[#eef5ed] p-3 text-xs font-bold text-[var(--brand)]"
                >
                  {agreement.id} · {agreement.status}
                </Link>
              ))}
              {!equipmentAgreements.length && (
                <p className="py-3 text-sm text-[var(--muted)]">No agreements are linked yet.</p>
              )}
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
