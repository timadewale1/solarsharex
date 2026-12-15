"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { EquipmentImage } from "@/components/equipment-image";
import dynamic from "next/dynamic";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
const EmbeddedLocationMap = dynamic(() => import("@/components/embedded-location-map"), {
  ssr: false,
});
export default function OperatorLiveEquipmentDetail() {
  const { equipmentId } = useParams<{ equipmentId: string }>();
  const [item, setItem] = useState<any>();
  useEffect(
    () =>
      equipmentId
        ? onSnapshot(
            doc(getFirebaseFirestore(), "equipment", equipmentId),
            (s) => setItem(s.exists() ? s.data() : null),
            snapshotErrorHandler(
              'app/operator/equipment/[equipmentId]/page.tsx doc(getFirebaseFirestore(), "equipment", equipmentId)',
            ),
          )
        : undefined,
    [equipmentId],
  );
  return (
    <OperatorShell title={item?.name || "Equipment details"}>
      <div className="space-y-5">
        <Link href="/operator/equipment" className="text-xs font-bold text-[#2d8242]">
          ← Back
        </Link>
        {item ? (
          <section className="overflow-hidden rounded-xl border border-[#dce6dc] bg-white">
            <div className="h-64">
              <EquipmentImage equipmentId={equipmentId} src={item.imageUrl} alt={item.name} />
            </div>
            <div className="p-6">
              <h2 className="text-2xl font-extrabold">{item.name || item.type || "Equipment"}</h2>
              <p className="mt-1 text-sm text-[#718078]">
                {item.type} · {item.specification}
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Location</p>
                  <p className="mt-2 text-sm font-bold">{item.location || "Pending"}</p>
                </div>
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Equipment power</p>
                  <p className="mt-2 text-sm font-bold capitalize">
                    {item.iotTelemetry?.powerState || "unknown"}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f1f7ef] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">Owner</p>
                  <p className="mt-2 text-sm font-bold">{item.ownerName || "Equipment owner"}</p>
                </div>
              </div>
              <h3 className="mt-7 font-extrabold">Operating instructions</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#52675a]">
                {item.instructions || "No instructions provided."}
              </p>
              {item.latitude && item.longitude && (
                <div className="mt-5">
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
            </div>
          </section>
        ) : (
          <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-sm text-[#718078]">
            Getting equipment details…
          </div>
        )}
      </div>
    </OperatorShell>
  );
}
