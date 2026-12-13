import Link from "next/link";
import { OwnerShell } from "@/components/owner-shell";
import { LiveEquipmentList } from "@/components/live-equipment-list";
export default function EquipmentPage() {
  return (
    <OwnerShell title="My equipment">
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold text-[#43a153]">Equipment portfolio</p>
            <h2 className="mt-1 text-2xl font-extrabold">My equipment</h2>
            <p className="mt-1 text-sm text-[#718078]">
              Review each asset, its location, operating status, and operator assignment.
            </p>
          </div>
          <Link
            href="/owner/equipment/new"
            className="rounded-lg bg-[#2d8242] px-3 py-2 text-center text-xs font-bold text-white"
          >
            Add equipment
          </Link>
        </div>
        <LiveEquipmentList />
      </div>
    </OwnerShell>
  );
}
