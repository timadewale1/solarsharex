"use client";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { firebaseIsConfigured, getFirebaseAuth } from "@/lib/firebase/client";
export function AdminWorkspaceGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<"loading" | "denied" | "allowed">("loading");
  useEffect(() => {
    if (!firebaseIsConfigured()) {
      setState("denied");
      return;
    }
    const stop = onAuthStateChanged(getFirebaseAuth(), (u) => {
      if (!u) {
        setState("denied");
        return;
      }
      void u
        .getIdTokenResult()
        .then(({ claims }) =>
          setState(
            ["admin", "operations", "superadmin"].includes(String(claims.role))
              ? "allowed"
              : "denied",
          ),
        )
        .catch(() => setState("denied"));
    });
    return () => {
      stop();
    };
  }, []);
  if (state === "allowed") return <>{children}</>;
  if (state === "denied")
    return <p className="p-8 text-center text-sm">This workspace is restricted to super-admins.</p>;
  return <p className="p-8 text-center text-sm">Checking admin access…</p>;
}
