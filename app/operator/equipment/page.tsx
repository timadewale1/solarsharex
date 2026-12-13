import { OperatorShell } from "@/components/operator-shell";
import { LiveOperatorEquipment } from "@/components/live-operator-equipment";
export default function OperatorEquipment() {
  return (
    <OperatorShell title="My equipment">
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#43a153]">Assigned equipment</p>
          <h2 className="mt-1 text-2xl font-extrabold">Assigned equipment</h2>
          <p className="mt-1 text-sm text-[#718078]">
            View the equipment you operate, its status, and the owner’s instructions.
          </p>
        </div>
        <LiveOperatorEquipment />
      </div>
    </OperatorShell>
  );
}
