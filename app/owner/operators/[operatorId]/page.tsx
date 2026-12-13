"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { OwnerShell } from "@/components/owner-shell";
import { getOperatorPublicProfile } from "@/lib/booking-actions";

type OperatorProfile = {
  displayName?: string;
  fullName?: string;
  verificationStatus?: string;
  location?: string;
  experience?: string;
  services?: string | string[];
};

export default function OperatorProfilePage() {
  const { operatorId } = useParams<{ operatorId: string }>();
  const [operator, setOperator] = useState<OperatorProfile | null | undefined>();

  useEffect(() => {
    let active = true;
    getOperatorPublicProfile(operatorId)
      .then((profile) => {
        if (active) setOperator(profile);
      })
      .catch((error) => {
        console.error("Could not load operator's public profile", error);
        if (active) setOperator(null);
      });
    return () => {
      active = false;
    };
  }, [operatorId]);

  const name = operator?.displayName || operator?.fullName || "Operator profile";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const services = Array.isArray(operator?.services)
    ? operator.services.join(" · ")
    : operator?.services;

  return (
    <OwnerShell title={name} eyebrow="Operator profile">
      <div className="mx-auto max-w-4xl space-y-5">
        <Link href="/owner/operators" className="text-xs font-bold text-[#2d8242]">
          ← Back to operators
        </Link>
        {operator === undefined ? (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
            Loading operator profile…
          </p>
        ) : !operator ? (
          <p className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
            Operator profile not found.
          </p>
        ) : (
          <section className="rounded-xl border border-[#dce6dc] bg-white p-5 sm:p-7">
            <div className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#173c2b] text-lg font-bold text-white">
                {initials || "OP"}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-extrabold">{name}</h2>
                  <span className="rounded-full bg-[#e8f2e8] px-2 py-1 text-[10px] font-bold text-[#236d37]">
                    {operator.verificationStatus || "Verification pending"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[#718078]">{operator.location || "Nearby"}</p>
              </div>
            </div>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-[#f1f7ef] p-4">
                <p className="text-[10px] uppercase tracking-wider text-[#718078]">Services</p>
                <p className="mt-2 text-sm font-bold">{services || "Not specified"}</p>
              </div>
              <div className="rounded-lg bg-[#f1f7ef] p-4">
                <p className="text-[10px] uppercase tracking-wider text-[#718078]">Experience</p>
                <p className="mt-2 whitespace-pre-wrap text-sm font-bold">
                  {operator.experience || "Not provided"}
                </p>
              </div>
            </div>
          </section>
        )}
      </div>
    </OwnerShell>
  );
}
