"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperatorShell } from "@/components/operator-shell";
import { EquipmentImage } from "@/components/equipment-image";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export default function OperatorMaintenance() {
  const [equipment, setEquipment] = useState<any[]>([]);
  useEffect(() => {
    const uid = getFirebaseAuth().currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(getFirebaseFirestore(), "equipment"), where("operatorId", "==", uid)),
      (s) => setEquipment(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      snapshotErrorHandler(
        'app/operator/maintenance/page.tsx query(collection(getFirebaseFirestore(), "equipment"), where("operatorId", "==", uid))',
      ),
    );
  }, []);
  const due = equipment.filter(
    (e) =>
      e.status === "maintenance" ||
      e.maintenanceStatus === "due" ||
      e.maintenanceStatus === "overdue",
  );
  return (
    <OperatorShell title="Maintenance">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Maintenance</p>
          <h2 className="mt-1 text-2xl font-extrabold">Equipment maintenance</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Review equipment status, owner instructions, and report issues quickly.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#173c2b] p-5 text-white">
            <p className="text-[10px] uppercase text-white/65">Assigned equipment</p>
            <p className="mt-3 text-2xl font-extrabold">{equipment.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Needs attention</p>
            <p className="mt-3 text-2xl font-extrabold">{due.length}</p>
          </div>
          <div className="rounded-xl border border-[#dce6dc] bg-white p-5">
            <p className="text-[10px] uppercase text-[#718078]">Operational</p>
            <p className="mt-3 text-2xl font-extrabold">{equipment.length - due.length}</p>
          </div>
        </div>
        <section className="grid gap-4 md:grid-cols-2">
          {equipment.map((e) => {
            const attention = due.some((d) => d.id === e.id);
            return (
              <article
                key={e.id}
                className="overflow-hidden rounded-xl border border-[#dce6dc] bg-white"
              >
                <div className="h-36">
                  <EquipmentImage equipmentId={e.id} src={e.imageUrl} alt={e.name || "Equipment"} />
                </div>
                <div className="p-5">
                  <div className="flex justify-between gap-3">
                    <h3 className="font-extrabold">{e.name || "Unnamed equipment"}</h3>
                    <span
                      className={`h-fit rounded-full px-2 py-1 text-[10px] font-bold ${attention ? "bg-[#fff5df] text-[#a66a0b]" : "bg-[#e8f2e8] text-[#236d37]"}`}
                    >
                      {attention ? "Needs attention" : "Operational"}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-[#718078]">
                    {e.maintenanceInstructions ||
                      e.operatingInstructions ||
                      "No maintenance note has been added by the owner."}
                  </p>
                  <div className="mt-5 flex gap-2">
                    <Link
                      href={`/operator/equipment/${e.id}`}
                      className="rounded-lg border border-[#dce6dc] px-3 py-2 text-xs font-bold"
                    >
                      View details
                    </Link>
                    <Link
                      href={`/operator/messages?equipment=${e.id}`}
                      className="rounded-lg bg-[#173c2b] px-3 py-2 text-xs font-bold text-white"
                    >
                      Report issue
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
        {!equipment.length && (
          <div className="rounded-xl border border-dashed border-[#cbd9cc] bg-white p-10 text-center text-sm text-[#718078]">
            No equipment is assigned to you yet.
          </div>
        )}
        <section className="rounded-xl bg-[#eef5ed] p-5">
          <h3 className="font-extrabold">Operating instructions</h3>
          <p className="mt-2 text-xs leading-6 text-[#52675a]">
            Always review the equipment details and owner-provided instructions before starting
            work. Report faults through messages so the owner has a traceable record.
          </p>
        </section>
      </div>
    </OperatorShell>
  );
}
