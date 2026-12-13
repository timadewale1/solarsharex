import Link from "next/link";
import { OperatorShell } from "@/components/operator-shell";
import { DashboardLiveSummary } from "@/components/dashboard-live-summary";
export default function OperatorDashboard() {
  return (
    <OperatorShell title="Operator dashboard">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Work overview</p>
          <h2 className="mt-1 text-2xl font-extrabold">Your work, all in one place</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Check assigned equipment, upcoming work, and new invitations from equipment owners.
          </p>
        </div>
        <DashboardLiveSummary role="operator" />
        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">What would you like to do?</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/operator/equipment"
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              View equipment
            </Link>
            <Link href="/operator/jobs" className="rounded-lg border px-4 py-3 text-xs font-bold">
              Open jobs
            </Link>
            <Link
              href="/operator/invitations"
              className="rounded-lg border px-4 py-3 text-xs font-bold"
            >
              View invitations
            </Link>
          </div>
        </section>
      </div>
    </OperatorShell>
  );
}
