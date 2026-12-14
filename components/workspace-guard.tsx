"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseIsConfigured, getFirebaseAuth } from "@/lib/firebase/client";
import { AdminWorkspaceGate } from "@/components/admin-workspace-gate";
export function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const requiresAuth =
    /^\/(owner|operator|booking|admin)(\/|$)/.test(path) ||
    path === "/onboarding" ||
    path === "/notifications";
  const [authState, setAuthState] = useState<"checking" | "authenticated" | "unauthenticated">(
    "checking",
  );

  useEffect(() => {
    if (!requiresAuth) return;
    setAuthState("checking");
    if (!firebaseIsConfigured()) {
      setAuthState("unauthenticated");
      router.replace("/auth/signin");
      return;
    }

    return onAuthStateChanged(getFirebaseAuth(), (user) => {
      if (!user) {
        setAuthState("unauthenticated");
        router.replace("/auth/signin");
        return;
      }
      setAuthState("authenticated");
    });
  }, [requiresAuth, router.replace]);

  if (requiresAuth && authState !== "authenticated") {
    return authState === "checking" ? (
      <p role="status" className="p-8 text-center text-sm">
        Checking your session…
      </p>
    ) : null;
  }
  if (/^\/admin(\/|$)/.test(path)) return <AdminWorkspaceGate>{children}</AdminWorkspaceGate>;
  return <>{children}</>;
}
