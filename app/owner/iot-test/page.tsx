"use client";

import { useEffect, useState, type FormEvent } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { AppShell } from "@/components/app-shell";
import { IoTTelemetryPanel } from "@/components/iot-telemetry-panel";
import { getFirebaseAuth, getFirebaseFirestore, getFirebaseFunctions } from "@/lib/firebase/client";
import type { AssetIoTTelemetry } from "@/types/asset";

const TEST_EQUIPMENT_ID = "baanool-iot-test-pump-1";
const TEST_OWNER_UID = "VXuZsSXH8dVoTzlspgeczl4uLMF3";

type TestEquipment = {
  ownerId?: string;
  isTestAsset?: boolean;
  iotTelemetry?: AssetIoTTelemetry;
};

export default function BaanoolIoTTestPage() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [prepared, setPrepared] = useState(false);
  const [item, setItem] = useState<TestEquipment | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (user) => {
      setAuthorized(user?.uid === TEST_OWNER_UID);
    });
  }, []);

  useEffect(() => {
    if (!authorized || !prepared) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "equipment", TEST_EQUIPMENT_ID),
      (snapshot) => {
        setItem(snapshot.exists() ? (snapshot.data() as TestEquipment) : null);
        setLoading(false);
      },
      () => {
        setMessage("Unable to read the test pump. Check the Firebase owner account and retry.");
        setLoading(false);
      },
    );
  }, [authorized, prepared]);

  async function seedTestOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const seed = httpsCallable<Record<string, never>, { equipmentId: string }>(
        getFirebaseFunctions(),
        "seedBaanoolTestOwner",
      );
      const result = await seed({});
      setPrepared(true);
      setMessage(`Test owner and pump are ready (${result.data.equipmentId}).`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not seed the test owner.");
    } finally {
      setBusy(false);
    }
  }

  if (authorized === null) {
    return (
      <AppShell>
        <p className="p-8 text-center text-sm text-[#718078]">Checking test account…</p>
      </AppShell>
    );
  }

  if (!authorized) {
    return (
      <AppShell>
        <p className="p-8 text-center text-sm text-[#718078]">
          Sign in with the designated IoT test owner account to open this test station.
        </p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <main className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#43a153]">
            Test-only integration
          </p>
          <h1 className="mt-2 text-3xl font-extrabold">IoT test station</h1>
          <p className="mt-2 text-sm text-[#718078]">
            Prepare the dedicated test owner and Pump 1 record, then sync one read-only device
            snapshot from your local machine.
          </p>
        </header>

        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <h2 className="font-extrabold">Prepare the test owner</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#52675a]">
            <li>
              This page is restricted to the single test Auth UID configured for the equipment
              integration.
            </li>
            <li>
              Seeding creates a clearly marked synthetic owner profile and one Pump 1 record. It
              does not modify any other account or equipment.
            </li>
            <li>
              After seeding, sign out and back in once to refresh the owner role before running the
              local sync command.
            </li>
          </ol>
          <form onSubmit={seedTestOwner} className="mt-5">
            <button
              disabled={busy}
              className="rounded-lg bg-[#2d8242] px-5 py-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {busy ? "Preparing…" : "Seed test owner + pump"}
            </button>
          </form>
          {message && (
            <p role="status" className="mt-4 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold">
              {message}
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-extrabold">Pump 1 test record</h2>
            <span className="rounded-full bg-[#fff5df] px-2 py-1 text-[10px] font-bold text-[#8f641a]">
              TEST DATA ONLY
            </span>
          </div>
          {!prepared ? (
            <p className="mt-3 text-sm text-[#718078]">
              Seed the test pump to start displaying its portal data.
            </p>
          ) : loading ? (
            <p className="mt-3 text-sm text-[#718078]">Loading test record…</p>
          ) : item ? (
            <IoTTelemetryPanel
              telemetry={item.iotTelemetry}
              isTestAsset={item.isTestAsset === true}
            />
          ) : (
            <p className="mt-3 text-sm text-[#718078]">
              The test pump has not been seeded. Use the button above.
            </p>
          )}
          <p className="mt-4 text-xs leading-5 text-[#718078]">
            The sync runner updates only this test record. It does not issue device commands or
            write to other equipment.
          </p>
        </section>
      </main>
    </AppShell>
  );
}
