"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { respondToOperatorInvitation } from "@/lib/booking-actions";
import { OperatorInvitationMessageThread } from "@/components/operator-invitation-message-thread";

type Invitation = {
  ownerName?: string;
  equipmentName?: string;
  location?: string;
  status?: string;
  external?: boolean;
  operatorId?: string | null;
};

type Profile = {
  role?: string;
  verificationStatus?: string;
  onboardingStatus?: string;
};

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const [item, setItem] = useState<Invitation | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [responding, setResponding] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    return onSnapshot(
      doc(getFirebaseFirestore(), "operatorInvitations", token),
      (snapshot) => setItem(snapshot.exists() ? (snapshot.data() as Invitation) : null),
      () => setItem(null),
    );
  }, [token]);

  useEffect(() => {
    let stopProfile: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopProfile?.();
      if (!user) {
        setProfile(null);
        return;
      }
      stopProfile = onSnapshot(
        doc(getFirebaseFirestore(), "users", user.uid),
        (snapshot) => setProfile(snapshot.exists() ? (snapshot.data() as Profile) : null),
        () => setProfile(null),
      );
    });
    return () => {
      stopAuth();
      stopProfile?.();
    };
  }, []);

  const onboardingComplete =
    profile?.onboardingStatus === "pending_review" || profile?.onboardingStatus === "approved";
  const isVerified =
    profile?.verificationStatus === "approved" && profile?.onboardingStatus === "approved";
  const externalOnboardingSubmitted =
    profile?.verificationStatus === "pending" && profile?.onboardingStatus === "pending_review";
  const canAccept =
    profile?.role === "operator" &&
    (item?.external ? isVerified || externalOnboardingSubmitted : isVerified) &&
    item?.status === "sent" &&
    (!item?.operatorId || item.operatorId === getFirebaseAuth().currentUser?.uid);

  async function accept() {
    setResponding(true);
    setMessage("");
    try {
      await respondToOperatorInvitation(token, "accepted");
      setMessage("Invitation accepted. You can now message the owner and review the agreement.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not accept this invitation.");
    } finally {
      setResponding(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f8f4] px-4 py-10 font-[Montserrat,Arial,sans-serif] text-[#14241c]">
      <div className="mx-auto max-w-xl rounded-2xl border border-[#dce6dc] bg-white p-6 shadow-sm sm:p-10">
        <Link href="/" className="flex items-center gap-2 text-sm font-extrabold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#173c2b] text-xs text-white">
            S
          </span>
          SolarShare<span className="text-[#43a153]">X</span>
        </Link>
        {item ? (
          <div className="mt-10">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#43a153]">
              Private equipment invitation
            </p>
            <h1 className="mt-3 text-3xl font-extrabold">
              You’ve been invited to manage equipment.
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#718078]">
              {item.ownerName || "An asset owner"} invited you to manage{" "}
              {item.equipmentName || "assigned equipment"}
              {item.location ? ` in ${item.location}` : ""}.
            </p>
            {item.status === "accepted" ? (
              <>
                <p className="mt-5 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]">
                  Invitation accepted
                  {profile?.verificationStatus !== "approved" &&
                    " · Your profile remains private until verification is approved."}
                </p>
                <OperatorInvitationMessageThread invitationId={token} />
                <Link
                  href="/operator/agreements"
                  className="mt-4 inline-block text-xs font-bold text-[#2d8242]"
                >
                  Review equipment agreements →
                </Link>
              </>
            ) : (
              <>
                <div className="mt-6 rounded-xl bg-[#eef5ed] p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#718078]">
                    Before accepting
                  </p>
                  <div className="mt-3 space-y-3 text-sm">
                    <p>
                      <b>1.</b> Create your SolarShareX account
                    </p>
                    <p>
                      <b>2.</b> Submit operator onboarding
                    </p>
                    <p>
                      <b>3.</b> Accept this invitation and start your private conversation
                    </p>
                  </div>
                </div>
                {!getFirebaseAuth().currentUser ? (
                  <>
                    <Link
                      href={`/auth/signup?invite=${token}`}
                      className="mt-7 block rounded-lg bg-[#2d8242] px-4 py-3.5 text-center text-sm font-extrabold text-white"
                    >
                      Sign up and continue
                    </Link>
                    <p className="mt-4 text-center text-xs text-[#718078]">
                      Already have an account?{" "}
                      <Link
                        href={`/auth/signin?invite=${token}`}
                        className="font-bold text-[#2d8242]"
                      >
                        Sign in to continue
                      </Link>
                    </p>
                  </>
                ) : profile?.role !== "operator" ? (
                  <p className="mt-6 rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
                    Sign in with an operator account to accept this invitation.
                  </p>
                ) : !onboardingComplete ? (
                  <Link
                    href={`/onboarding?role=operator&invite=${token}`}
                    className="mt-7 block rounded-lg bg-[#2d8242] px-4 py-3.5 text-center text-sm font-extrabold text-white"
                  >
                    Complete operator onboarding
                  </Link>
                ) : (
                  <>
                    {!item.external && !isVerified && (
                      <p className="mt-5 rounded-lg bg-[#fff5df] p-3 text-xs text-[#8f641a]">
                        This marketplace invitation requires admin verification before it can be
                        accepted.
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={responding || !canAccept}
                      onClick={() => void accept()}
                      className="mt-5 w-full rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {responding ? "Accepting…" : "Accept invitation"}
                    </button>
                    {message && (
                      <p
                        role="status"
                        className="mt-3 text-center text-xs font-semibold text-[#28743b]"
                      >
                        {message}
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="mt-10 rounded-xl border border-dashed border-[#c9ddcc] p-8 text-center">
            <h1 className="text-xl font-extrabold">Invitation unavailable</h1>
            <p className="mt-2 text-sm text-[#718078]">
              This invitation may have expired, been accepted, or the link is incorrect.
            </p>
            <Link
              href="/"
              className="mt-5 inline-block rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
            >
              Return home
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
