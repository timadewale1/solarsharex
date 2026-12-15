"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  browserLocalPersistence,
  sendEmailVerification,
  setPersistence,
  updateProfile,
} from "firebase/auth";
import { Eye, EyeOff } from "lucide-react";
import { AuthFrame } from "@/components/auth-frame";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import { recordLegalConsent } from "@/lib/legal-consent";
import {
  buildEmailVerificationPath,
  emailVerificationInviteKey,
  emailVerificationRoleKey,
  emailVerificationSentAtKey,
} from "@/lib/email-verification";
import type { User } from "firebase/auth";
import Link from "next/link";
const roles = [
  { id: "asset_owner", label: "Asset owner" },
  { id: "operator", label: "Operator" },
  { id: "booking_agent", label: "Booking agent" },
] as const;
type SignupRole = (typeof roles)[number]["id"];

export default function SignupPage() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [role, setRole] = useState<SignupRole>("asset_owner");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [createdUser, setCreatedUser] = useState<User | null>(null);
  const [setupRetryAvailable, setSetupRetryAvailable] = useState(false);
  const [isSetupRetryAttempt, setIsSetupRetryAttempt] = useState(false);
  const inviteToken =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("invite")
      : null;
  const effectiveRole: SignupRole = inviteToken ? "operator" : role;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setMsg("Passwords do not match.");
      return;
    }
    let signupUser = createdUser;
    setIsSetupRetryAttempt(Boolean(signupUser && setupRetryAvailable));
    try {
      const firstName = String(f.get("firstName")).trim();
      const lastName = String(f.get("lastName")).trim();
      const fullName = [firstName, lastName].filter(Boolean).join(" ");
      let user = signupUser;
      if (!user) {
        const auth = getFirebaseAuth();
        await setPersistence(auth, browserLocalPersistence);
        const credential = await createUserWithEmailAndPassword(
          auth,
          String(f.get("email")),
          String(f.get("password")),
        );
        user = credential.user;
        signupUser = user;
        setCreatedUser(user);
      }
      await updateProfile(user, { displayName: fullName });
      window.localStorage.setItem(emailVerificationRoleKey(user.uid), effectiveRole);
      if (inviteToken) {
        window.localStorage.setItem(emailVerificationInviteKey(user.uid), inviteToken);
      } else {
        window.localStorage.removeItem(emailVerificationInviteKey(user.uid));
      }
      await recordLegalConsent(effectiveRole);
      setSetupRetryAvailable(false);
      const verificationPath = buildEmailVerificationPath(effectiveRole, inviteToken);
      try {
        await sendEmailVerification(user);
      } catch (error) {
        console.error("Verification email could not be sent", error);
        router.push(`${verificationPath}&sendError=1`);
        return;
      }
      window.localStorage.setItem(emailVerificationSentAtKey(user.uid), String(Date.now()));
      router.push(verificationPath);
    } catch (error) {
      console.error("Signup failed", error);
      if (signupUser) setSetupRetryAvailable(true);
      setMsg(
        signupUser
          ? "Your account was created, but we couldn't finish setting it up yet. Submit again to retry."
          : mapFirebaseErrorMessage(error, "auth"),
      );
    } finally {
      setIsSetupRetryAttempt(false);
    }
  }
  return (
    <AuthFrame>
      <PendingForm onSubmit={submit} className="mt-8 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold">
            First name
            <input required name="firstName" className="auth-input" />
          </label>
          <label className="text-xs font-bold">
            Last name
            <input required name="lastName" className="auth-input" />
          </label>
        </div>
        <label className="block text-xs font-bold">
          Email
          <input required name="email" type="email" className="auth-input" />
        </label>
        <label className="block text-xs font-bold">
          I’m signing up as
          <select
            name="role"
            required
            value={effectiveRole}
            disabled={Boolean(inviteToken || createdUser)}
            onChange={(event) => setRole(event.target.value as SignupRole)}
            className="auth-input cursor-pointer border-[#c9d8ca] bg-white text-[#173c2b] shadow-sm focus:border-[#2d8242] focus:ring-2 focus:ring-[#2d8242]/15"
          >
            {roles.map((option) => (
              <option value={option.id} key={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold">
          Password
          <span className="relative mt-1.5 block">
            <input
              required
              id="signup-password"
              name="password"
              minLength={8}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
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
        <label className="block text-xs font-bold">
          Confirm password
          <span className="relative mt-1.5 block">
            <input
              required
              id="signup-confirm-password"
              name="confirm"
              minLength={8}
              type={showConfirmation ? "text" : "password"}
              autoComplete="new-password"
              className="auth-input pr-12"
            />
            <button
              type="button"
              aria-label={
                showConfirmation ? "Hide confirmation password" : "Show confirmation password"
              }
              aria-pressed={showConfirmation}
              onClick={() => setShowConfirmation((visible) => !visible)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5e7065]"
            >
              {showConfirmation ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </span>
        </label>
        <label className="flex items-start gap-3 text-xs leading-5 text-[#52675a]">
          <input
            required
            name="legalConsent"
            type="checkbox"
            value="accepted"
            className="mt-1 h-4 w-4 shrink-0 accent-[#2d8242]"
          />
          <span>
            I have read and agree to the{" "}
            <Link
              href="/terms"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-[#2d8242] underline"
            >
              Terms and Conditions
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-[#2d8242] underline"
            >
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        {msg && <p className="rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">{msg}</p>}
        <PendingSubmitButton
          pendingLabel={isSetupRetryAttempt ? "Completing account setup…" : "Creating account…"}
          className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
        >
          {setupRetryAvailable ? "Retry account setup →" : "Create account →"}
        </PendingSubmitButton>
      </PendingForm>
      <p className="mt-6 text-center text-xs text-[#7a867d]">
        Already have an account?{" "}
        <Link href="/auth/signin" className="font-bold text-[#2d8242]">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
