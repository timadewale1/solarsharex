"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { AdminWorkspaceGate } from "@/components/admin-workspace-gate";
export function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    const raw = window.localStorage.getItem("solarsharex_session_expires_at");
    if (!raw) return;
    const expiresAt = Number(raw);
    if (!expiresAt) return;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      window.localStorage.removeItem("solarsharex_session_expires_at");
      void signOut(getFirebaseAuth()).finally(() => router.replace("/auth/signin"));
      return;
    }
    const timeout = window.setTimeout(() => {
      window.localStorage.removeItem("solarsharex_session_expires_at");
      void signOut(getFirebaseAuth()).finally(() => router.replace("/auth/signin"));
    }, remaining);
    return () => window.clearTimeout(timeout);
  }, [router, path]);
  if (/^\/admin(\/|$)/.test(path)) return <AdminWorkspaceGate>{children}</AdminWorkspaceGate>;
  return <>{children}</>;
}
