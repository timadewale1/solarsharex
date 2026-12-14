"use client";

import { useState } from "react";
import { browserLocalPersistence, setPersistence, signInWithEmailAndPassword } from "firebase/auth";
import { useRouter } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import { getFirebaseUserRole } from "@/lib/firebase/user-role";
import { getNonAdminWorkspacePath } from "@/lib/firebase/workspace-path";

const adminRoles = new Set(["admin", "operations", "superadmin"]);

export default function AdminLoginPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
      const auth = getFirebaseAuth();
      await setPersistence(auth, browserLocalPersistence);
      const credential = await signInWithEmailAndPassword(
        auth,
        String(formData.get("email")),
        String(formData.get("password")),
      );
      const { claims } = await credential.user.getIdTokenResult(true);
      const role = typeof claims.role === "string" ? claims.role : undefined;
      if (role && adminRoles.has(role)) {
        router.replace("/admin");
        return;
      }

      const profileRole = role ?? (await getFirebaseUserRole(credential.user));
      router.replace(getNonAdminWorkspacePath(profileRole));
    } catch (error) {
      console.error("Admin sign in failed", error);
      setMessage(mapFirebaseErrorMessage(error, "auth"));
    }
  }

  return (
    <AuthFrame mode="signin">
      <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#435247]">
        Administrator access
      </p>
      <PendingForm onSubmit={submit} className="mt-4 space-y-4">
        <label className="block text-xs font-bold">
          Email
          <input
            required
            name="email"
            type="email"
            autoComplete="username"
            className="auth-input"
          />
        </label>
        <label className="block text-xs font-bold">
          Password
          <input
            required
            name="password"
            type="password"
            autoComplete="current-password"
            className="auth-input"
          />
        </label>
        {message && <p className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">{message}</p>}
        <PendingSubmitButton
          pendingLabel="Signing in…"
          className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
        >
          Sign in to admin →
        </PendingSubmitButton>
      </PendingForm>
    </AuthFrame>
  );
}
