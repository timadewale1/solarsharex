import Link from "next/link";
import { OwnerShell } from "@/components/owner-shell";
import { DashboardLiveSummary } from "@/components/dashboard-live-summary";
export default function OwnerDashboard() {
  return (
    <OwnerShell title="Owner dashboard">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Portfolio overview</p>
          <h2 className="mt-1 text-2xl font-extrabold">Keep your equipment earning</h2>
          <p className="mt-1 text-sm text-[#718078]">
            See what needs your attention, manage your equipment, and coordinate each booking.
          </p>
        </div>
        <DashboardLiveSummary role="owner" />
        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">What would you like to do?</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/owner/equipment"
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Manage equipment
            </Link>
            <Link href="/owner/requests" className="rounded-lg border px-4 py-3 text-xs font-bold">
              Open request queue
            </Link>
            <Link
              href="/owner/invitations"
              className="rounded-lg border px-4 py-3 text-xs font-bold"
            >
              Invitation history
            </Link>
          </div>
        </section>
      </div>
    </OwnerShell>
  );
}
