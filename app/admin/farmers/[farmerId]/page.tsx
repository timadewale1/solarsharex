"use client";

import Link from "next/link";
import { doc, onSnapshot } from "firebase/firestore";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminBackButton } from "@/components/admin-back-button";
import { AppShell } from "@/components/app-shell";
import { useAdminDemo } from "@/components/admin-demo-mode";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";

export default function AdminFarmerDetails() {
  const { farmerId } = useParams<{ farmerId: string }>();
  const { demoMode } = useAdminDemo();
  const [farmer, setFarmer] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (demoMode || !farmerId) {
      setFarmer(null);
      return;
    }
    return onSnapshot(
      doc(getFirebaseFirestore(), "farmers", farmerId),
      (snapshot) => setFarmer(snapshot.exists() ? snapshot.data() : null),
      snapshotErrorHandler(
        'app/admin/farmers/[farmerId]/page.tsx doc(getFirebaseFirestore(), "farmers", farmerId)',
      ),
    );
  }, [demoMode, farmerId]);

  const fields: Array<[string, unknown]> = farmer
    ? [
        ["Name", farmer.name],
        ["Phone", farmer.phone],
        ["Community", farmer.community],
        ["Farm location", farmer.farmLocation],
        ["Farm size", farmer.farmSize],
        ["Notes", farmer.notes],
      ]
    : [];
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-5">
        <AdminBackButton fallback="/admin/farmers" />
        {!farmer ? (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
            {demoMode ? "Farmer details are hidden in demo mode." : "Farmer record not found."}
          </section>
        ) : (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-6">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
              Farmer profile
            </p>
            <h1 className="mt-2 text-2xl font-extrabold">{String(farmer.name || farmerId)}</h1>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {fields.map(([label, value]) => (
                <div key={label} className="rounded-lg bg-[#f6f8f4] p-4">
                  <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                  <p className="mt-2 text-sm font-bold">{String(value || "—")}</p>
                </div>
              ))}
            </div>
            {typeof farmer.bookingAgentId === "string" && (
              <Link
                href={`/admin/users/${farmer.bookingAgentId}`}
                className="mt-5 inline-block text-xs font-bold text-[#28743b]"
              >
                Open booking agent profile →
              </Link>
            )}
          </section>
        )}
      </main>
    </AppShell>
  );
}
