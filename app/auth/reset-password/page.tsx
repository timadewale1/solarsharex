"use client";

import React, { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";

export default function ResetPasswordPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email);
      setMessage("If an account exists for this email, a password reset link has been sent.");
    } catch (reason) {
      const code =
        typeof reason === "object" && reason && "code" in reason ? String(reason.code) : "";
      if (code === "auth/user-not-found") {
        setMessage("If an account exists for this email, a password reset link has been sent.");
      } else {
        setError(mapFirebaseErrorMessage(reason, "auth"));
      }
    }
  }

  return (
    <AuthFrame mode="signin">
      <h2 className="mt-8 text-lg font-extrabold text-[#173c2b]">Reset your password</h2>
      <p className="mt-2 text-sm leading-6 text-[#6b786f]">
        Enter the email on your account and we’ll send a reset link if it’s registered.
      </p>
      <PendingForm onSubmit={submit} className="mt-5 space-y-4">
        <label className="block text-xs font-bold">
          Email
          <input required name="email" type="email" autoComplete="email" className="auth-input" />
        </label>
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
        <PendingSubmitButton
          pendingLabel="Sending reset link…"
          className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
        >
          Send reset link
        </PendingSubmitButton>
      </PendingForm>
      <p className="mt-6 text-center text-xs text-[#7a867d]">
        Remembered your password?{" "}
        <Link href="/auth/signin" className="font-bold text-[#2d8242]">
          Back to sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
