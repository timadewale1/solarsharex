import Link from "next/link";
import { BookingShell } from "@/components/booking-shell";
import { DashboardLiveSummary } from "@/components/dashboard-live-summary";
export default function BookingHome() {
  return (
    <BookingShell title="Community overview">
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Community booking desk</p>
          <h2 className="mt-1 text-2xl font-extrabold">Keep community bookings moving</h2>
          <p className="mt-1 text-sm text-[#718078]">
            Add farmers, prepare service requests, and follow orders from one clear workspace.
          </p>
        </div>
        <DashboardLiveSummary role="booking" />
        <section className="rounded-xl border border-[#dce6dc] bg-white p-5">
          <h3 className="font-extrabold">What would you like to do?</h3>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/booking/farmers/new"
              className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Add farmer
            </Link>
            <Link
              href="/booking/requests/new"
              className="rounded-lg border px-4 py-3 text-xs font-bold"
            >
              Create request
            </Link>
            <Link href="/booking/orders" className="rounded-lg border px-4 py-3 text-xs font-bold">
              Manage orders
            </Link>
          </div>
        </section>
      </div>
    </BookingShell>
  );
}
