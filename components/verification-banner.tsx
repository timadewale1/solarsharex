"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
export function VerificationBanner() {
  const [state, setState] = useState<string>("loading");
  const path = usePathname();
  const profileHref = path.startsWith("/owner")
    ? "/owner/settings#verification"
    : path.startsWith("/operator")
      ? "/operator/settings#verification"
      : "/booking/settings#verification";
  useEffect(() => {
    try {
      const uid = getFirebaseAuth().currentUser?.uid;
      if (!uid) {
        setState("signed_out");
        return;
      }
      return onSnapshot(
        doc(getFirebaseFirestore(), "users", uid),
        (s) => setState(String(s.data()?.verificationStatus || "pending")),
        () => setState("pending"),
      );
    } catch {
      setState("signed_out");
    }
  }, []);
  if (state === "approved")
    return (
      <div className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]">
        Verified account · Your workspace is fully active.
      </div>
    );
  if (state === "rejected")
    return (
      <div className="rounded-lg bg-[#fff0ef] p-3 text-xs font-semibold text-[#b42318]">
        Verification needs changes.{" "}
        <Link href={profileHref} className="underline">
          Review and resubmit your details.
        </Link>
      </div>
    );
  if (state === "pending")
    return (
      <div className="rounded-lg bg-[#fff5df] p-3 text-xs font-semibold text-[#8f641a]">
        Pending review · You can view your workspace while an admin reviews your identity.
      </div>
    );
  return null;
}
