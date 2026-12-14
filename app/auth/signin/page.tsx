"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserLocalPersistence, setPersistence, signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { AuthFrame } from "@/components/auth-frame";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import {
  buildEmailVerificationPath,
  emailVerificationInviteKey,
  emailVerificationRoleKey,
} from "@/lib/email-verification";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
export default function SigninPage() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const auth = getFirebaseAuth();
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(
        auth,
        String(f.get("email")),
        String(f.get("password")),
      );
      await cred.user.reload();
      const [token, snap] = await Promise.all([
        cred.user.getIdTokenResult(true),
        getDoc(doc(getFirebaseFirestore(), "users", cred.user.uid)),
      ]);
      const role = String(
        token.claims.role ||
          snap.data()?.role ||
          window.localStorage.getItem(emailVerificationRoleKey(cred.user.uid)) ||
          "",
      );
      const inviteToken =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("invite") ||
            window.localStorage.getItem(emailVerificationInviteKey(cred.user.uid))
          : null;
      if (!cred.user.emailVerified) {
        router.push(buildEmailVerificationPath(role, inviteToken));
        return;
      }
      if (role === "asset_owner") {
        void fetch("/api/iot/baanool", {
          method: "POST",
          headers: {
            authorization: `Bearer ${await cred.user.getIdToken()}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({ action: "login" }),
        }).catch(() => undefined);
      }
      if (inviteToken) {
        router.push(`/invite/${encodeURIComponent(inviteToken)}`);
        return;
      }
      router.push(
        ["admin", "operations", "superadmin"].includes(role)
          ? "/admin"
          : role === "asset_owner"
            ? "/owner"
            : role === "operator"
              ? "/operator"
              : role === "booking_agent"
                ? "/booking"
                : "/onboarding",
      );
    } catch (error) {
      console.error("Sign in failed", error);
      setMsg(mapFirebaseErrorMessage(error, "auth"));
    }
  }
  return (
    <AuthFrame mode="signin">
      <PendingForm onSubmit={submit} className="mt-8 space-y-4">
        <label className="block text-xs font-bold">
          Email
          <input required name="email" type="email" className="auth-input" />
        </label>
        <label className="block text-xs font-bold">
          Password
          <span className="relative mt-1.5 block">
            <input
              required
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="auth-input pr-12"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5e7065]"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        {msg && <p className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">{msg}</p>}
        <PendingSubmitButton
          pendingLabel="Signing in…"
          className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
        >
          Sign in →
        </PendingSubmitButton>
      </PendingForm>
      <p className="mt-3 text-center text-xs text-[#7a867d]">
        <Link href="/auth/reset-password" className="font-bold text-[#2d8242]">
          Forgot password?
        </Link>
      </p>
      <p className="mt-6 text-center text-xs text-[#7a867d]">
        New to the network?{" "}
        <Link href="/auth/signup" className="font-bold text-[#2d8242]">
          Create an account
        </Link>
      </p>
    </AuthFrame>
  );
}
