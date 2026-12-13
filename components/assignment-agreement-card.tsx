import Link from "next/link";
import type { AssignmentAgreementStatus } from "@/types/assignment-agreement";

export function AssignmentAgreementCard({
  role,
  status = "draft",
  equipmentName,
  operatorName,
  operatorSharePercent,
}: Readonly<{
  role: "owner" | "operator";
  status?: AssignmentAgreementStatus;
  equipmentName: string;
  operatorName: string;
  operatorSharePercent: number;
}>) {
  const locked = status === "locked";
  return (
    <section className="rounded-xl border border-[#c9ddcc] bg-[#eef5ed] p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
            Equipment assignment agreement
          </p>
          <h3 className="mt-2 text-sm font-extrabold">
            {equipmentName} · {operatorName}
          </h3>
          <p className="mt-1 text-xs leading-5 text-[#52675a]">
            Operator share: <b>{operatorSharePercent}%</b> of the owner/operator settlement pool per
            verified job.
          </p>
        </div>
        <span
          className={`w-fit rounded-full px-2 py-1 text-[10px] font-bold ${locked ? "bg-[#d7eedb] text-[#236d37]" : "bg-[#fff5df] text-[#8f641a]"}`}
        >
          {locked ? "Locked" : status.replaceAll("_", " ")}
        </span>
      </div>
      {locked ? (
        <p className="mt-4 text-xs font-semibold text-[#236d37]">
          Both parties signed. Terms are locked and will be snapshotted onto every accepted job.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Link
            href={role === "owner" ? "/owner/agreements" : "/operator/agreements"}
            className="rounded-lg bg-[#2d8242] px-3 py-2 text-center text-xs font-bold text-white"
          >
            {role === "owner" ? "Review & sign agreement" : "Review & sign"}
          </Link>
          <p className="text-[10px] text-[#718078]">
            Signing happens in-app after both parties agree in messages.
          </p>
        </div>
      )}
    </section>
  );
}
