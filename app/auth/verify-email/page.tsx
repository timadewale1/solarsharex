"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, sendEmailVerification, type User } from "firebase/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import {
  buildEmailVerificationPath,
  emailVerificationInviteKey,
  emailVerificationRoleKey,
  emailVerificationSentAtKey,
  EMAIL_VERIFICATION_RESEND_DELAY_MS,
} from "@/lib/email-verification";

function getVerificationContext(uid?: string) {
  const params = new URLSearchParams(window.location.search);
  return {
    role:
      params.get("role") ||
      (uid ? window.localStorage.getItem(emailVerificationRoleKey(uid)) : "") ||
      "",
    inviteToken:
      params.get("invite") ||
      (uid ? window.localStorage.getItem(emailVerificationInviteKey(uid)) : null),
    sendFailed: params.get("sendError") === "1",
  };
}

export default function VerifyEmailPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(
    () =>
      onAuthStateChanged(getFirebaseAuth(), (currentUser) => {
        setUser(currentUser);
        setEmailVerified(Boolean(currentUser?.emailVerified));
        setAuthReady(true);
      }),
    [],
  );

  useEffect(() => {
    if (!user) {
      setRemainingSeconds(null);
      return;
    }

    const updateCountdown = () => {
      const sentAt = Number(localStorage.getItem(emailVerificationSentAtKey(user.uid)));
      const remaining =
        Number.isFinite(sentAt) && sentAt > 0
          ? Math.max(
              0,
              Math.ceil((sentAt + EMAIL_VERIFICATION_RESEND_DELAY_MS - Date.now()) / 1000),
            )
          : 0;
      setRemainingSeconds(remaining);
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(interval);
  }, [user?.uid]);

  async function resendVerificationEmail() {
    if (!user || remainingSeconds !== 0 || sending) return;
    setSending(true);
    setMessage("");
    setError("");
    await sendVerificationEmail(user);
  }

  async function sendVerificationEmail(currentUser: User) {
    try {
      await sendEmailVerification(currentUser);
      localStorage.setItem(emailVerificationSentAtKey(currentUser.uid), String(Date.now()));
      setRemainingSeconds(60);
      setMessage(
        `A new verification email was sent to ${currentUser.email || "your email address"}.`,
      );
    } catch (reason) {
      console.error("Could not resend verification email", reason);
      setError(mapFirebaseErrorMessage(reason, "auth"));
    } finally {
      setSending(false);
    }
  }

  async function confirmVerification() {
    if (!user) return;
    setMessage("");
    setError("");
    try {
      await user.reload();
      if (!user.emailVerified) {
        setEmailVerified(false);
        setMessage(
          "Your email is not verified yet. Check your inbox and spam folder, then try again.",
        );
        return;
      }
      setEmailVerified(true);
      const { role, inviteToken } = getVerificationContext(user.uid);
      const onboarding = new URLSearchParams();
      if (role) onboarding.set("role", role);
      if (inviteToken) onboarding.set("invite", inviteToken);
      router.replace(`/onboarding${onboarding.size ? `?${onboarding.toString()}` : ""}`);
    } catch (reason) {
      console.error("Could not refresh email verification status", reason);
      setError(mapFirebaseErrorMessage(reason, "auth"));
    }
  }

  const context = typeof window === "undefined" ? null : getVerificationContext(user?.uid);

  return (
    <AuthFrame mode="verification">
      <div className="mt-8 space-y-4">
        <p className="text-sm leading-6 text-[#52675a]">
          {context?.sendFailed
            ? "We couldn’t send the verification email. Use the button below to try again."
            : "Check your inbox and spam folder for the email verification link"}
          {user?.email ? (
            <>
              {" "}
              sent to <span className="font-bold text-[#173c2b]">{user.email}</span>.
            </>
          ) : (
            "."
          )}
        </p>
        {authReady && !user && (
          <p role="alert" className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
            Sign in with the account you just created to continue verification.
          </p>
        )}
        {emailVerified && (
          <p role="status" className="rounded-lg bg-[#eef5ed] p-3 text-xs text-[#28743b]">
            Your email is verified. Continue to finish setting up your account.
          </p>
        )}
        {message && (
          <p role="status" className="rounded-lg bg-[#eef5ed] p-3 text-xs text-[#28743b]">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
            {error}
          </p>
        )}
        {emailVerified ? (
          <button
            type="button"
            onClick={() => void confirmVerification()}
            className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
          >
            Continue to onboarding →
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            disabled={!user || remainingSeconds === null || remainingSeconds > 0 || sending}
            className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending
              ? "Sending verification email…"
              : remainingSeconds === null
                ? "Loading resend availability…"
                : remainingSeconds > 0
                  ? `Resend email in ${remainingSeconds}s`
                  : "Resend verification email"}
          </button>
        )}
        {!emailVerified && user && (
          <button
            type="button"
            onClick={() => void confirmVerification()}
            className="w-full rounded-lg border border-[#c9d8ca] px-4 py-3 text-sm font-bold text-[#173c2b]"
          >
            I’ve verified my email
          </button>
        )}
        <p className="text-center text-xs text-[#7a867d]">
          Need a different account?{" "}
          <Link href="/auth/signin" className="font-bold text-[#2d8242]">
            Sign in
          </Link>
        </p>
      </div>
    </AuthFrame>
  );
}
