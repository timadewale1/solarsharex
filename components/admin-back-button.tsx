"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function AdminBackButton({ fallback = "/admin" }: Readonly<{ fallback?: string }>) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallback);
      }}
      className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand)]"
    >
      <ArrowLeft size={14} aria-hidden="true" />
      Back
    </button>
  );
}
