"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseIsConfigured, getFirebaseAuth } from "@/lib/firebase/client";
import { getFirebaseUserRole } from "@/lib/firebase/user-role";
import { AdminWorkspaceGate } from "@/components/admin-workspace-gate";

type GuardState = {
  scope: string | null;
  status: "checking" | "authenticated" | "unauthenticated" | "redirecting" | "error";
};

function getRequiredRole(path: string) {
  if (/^\/owner(\/|$)/.test(path)) return "asset_owner";
  if (/^\/operator(\/|$)/.test(path)) return "operator";
  if (/^\/booking(\/|$)/.test(path)) return "booking_agent";
  return undefined;
}

function getWorkspacePath(role: string | undefined) {
  if (role === "asset_owner") return "/owner";
  if (role === "operator") return "/operator";
  if (role === "booking_agent") return "/booking";
  if (role && ["admin", "operations", "superadmin"].includes(role)) return "/admin";
  return "/onboarding";
}

export function WorkspaceGuard({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const requiresAuth =
    /^\/(owner|operator|booking|admin)(\/|$)/.test(path) ||
    path === "/onboarding" ||
    path === "/notifications";
  const expectedRole = getRequiredRole(path);
  const scope = requiresAuth
    ? (expectedRole ?? (/^\/admin(\/|$)/.test(path) ? "admin" : "auth"))
    : null;
  const [guardState, setGuardState] = useState<GuardState>({
    scope: null,
    status: "checking",
  });

  useEffect(() => {
    if (!requiresAuth) return;
    let active = true;
    let authEvent = 0;
    let stopAuth: (() => void) | undefined;
    setGuardState({ scope, status: "checking" });
    if (!firebaseIsConfigured()) {
      setGuardState({ scope, status: "unauthenticated" });
      router.replace("/auth/signin");
      return () => {
        active = false;
      };
    }

    stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      if (!active) return;
      const currentEvent = ++authEvent;
      setGuardState({ scope, status: "checking" });
      if (!user) {
        setGuardState({ scope, status: "unauthenticated" });
        router.replace("/auth/signin");
        return;
      }

      if (!expectedRole) {
        setGuardState({ scope, status: "authenticated" });
        return;
      }

      void getFirebaseUserRole(user)
        .then((role) => {
          if (!active || currentEvent !== authEvent) return;
          if (role !== expectedRole) {
            setGuardState({ scope, status: "redirecting" });
            router.replace(getWorkspacePath(role));
            return;
          }
          setGuardState({ scope, status: "authenticated" });
        })
        .catch((error: unknown) => {
          if (!active || currentEvent !== authEvent) return;
          console.error("Could not verify workspace role", error);
          setGuardState({ scope, status: "error" });
        });
    });
    return () => {
      active = false;
      stopAuth?.();
    };
  }, [expectedRole, requiresAuth, router.replace, scope]);

  if (requiresAuth) {
    if (guardState.scope !== scope || guardState.status === "checking") {
      return (
        <p role="status" className="p-8 text-center text-sm">
          Checking your session…
        </p>
      );
    }
    if (guardState.status === "error") {
      return (
        <p role="alert" className="p-8 text-center text-sm">
          Unable to verify your workspace access. Please try again later.
        </p>
      );
    }
    if (guardState.status === "redirecting") {
      return (
        <p role="status" className="p-8 text-center text-sm">
          Redirecting to your workspace…
        </p>
      );
    }
    if (guardState.status !== "authenticated") return null;
  }
  if (/^\/admin(\/|$)/.test(path)) return <AdminWorkspaceGate>{children}</AdminWorkspaceGate>;
  return <>{children}</>;
}
