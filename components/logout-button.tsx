"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { PendingActionButton } from "@/components/pending-actions";

export function LogoutButton() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function logout() {
    setError("");
    try {
      await signOut(getFirebaseAuth());
      router.replace("/auth/signin");
    } catch {
      setError("Logout failed. Please try again.");
    }
  }

  return (
    <div className="border-t border-[#edf1ed] p-4">
      {error && (
        <p role="status" aria-live="polite" className="mb-2 text-[10px] text-red-700">
          {error}
        </p>
      )}
      <PendingActionButton
        onClick={logout}
        pendingLabel="Logging out…"
        className="w-full text-left text-xs font-bold text-[#b42318]"
      >
        Log out
      </PendingActionButton>
    </div>
  );
}
