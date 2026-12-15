"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { doc, onSnapshot } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { AuthFrame } from "@/components/auth-frame";
import { LocationPicker } from "@/components/location-picker";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { getFirebaseAuth, getFirebaseFirestore, getFirebaseStorage } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";
import { submitOnboarding } from "@/lib/booking-actions";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
const roles = [
  { id: "asset_owner", title: "Asset owner" },
  { id: "operator", title: "Operator" },
  { id: "booking_agent", title: "Booking agent" },
] as const;
type Role = (typeof roles)[number]["id"];
async function upload(file: File, name: string) {
  const uid = getFirebaseAuth().currentUser?.uid;
  if (!uid) throw Error("Sign in required");
  const target = ref(getFirebaseStorage(), `onboarding/${uid}/${Date.now()}-${name}`);
  await uploadBytes(target, file);
  return getDownloadURL(target);
}
export default function OnboardingPage() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("asset_owner");
  const [location, setLocation] = useState({ label: "", latitude: "", longitude: "" });
  const [status, setStatus] = useState("");
  const [toast, setToast] = useState("");
  const [notifications, setNotifications] = useState(true);
  const [existingProfile, setExistingProfile] = useState<Record<string, any> | null>(null);
  useEffect(() => {
    const requestedRole = roles.find(
      (item) => item.id === new URLSearchParams(window.location.search).get("role"),
    );
    if (requestedRole) setRole(requestedRole.id);

    let stopProfile: (() => void) | undefined;
    let stopPreferences: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (authUser) => {
      stopProfile?.();
      stopPreferences?.();
      if (!authUser) {
        setExistingProfile(null);
        return;
      }
      const accountDetails = {
        fullName: authUser.displayName || "",
        email: authUser.email || "",
      };
      setExistingProfile(accountDetails);
      stopProfile = onSnapshot(
        doc(getFirebaseFirestore(), "users", authUser.uid),
        (snapshot) => {
          if (!snapshot.exists()) return;
          const profile = snapshot.data();
          setExistingProfile({
            ...accountDetails,
            ...profile,
            fullName: profile.fullName || profile.displayName || accountDetails.fullName,
            email: profile.email || accountDetails.email,
          });
          if (roles.some((item) => item.id === profile.role)) setRole(profile.role);
          setLocation({
            label: profile.address || "",
            latitude: String(profile.latitude ?? ""),
            longitude: String(profile.longitude ?? ""),
          });
        },
        snapshotErrorHandler(
          'app/onboarding/page.tsx doc(getFirebaseFirestore(), "users", authUser.uid)',
        ),
      );
      stopPreferences = onSnapshot(
        doc(getFirebaseFirestore(), "users", authUser.uid, "preferences", "workspace"),
        (snapshot) => setNotifications(snapshot.data()?.notifications !== false),
        snapshotErrorHandler(
          'app/onboarding/page.tsx doc(getFirebaseFirestore(), "users", authUser.uid, "preferences", "workspace")',
        ),
      );
    });
    return () => {
      stopAuth();
      stopProfile?.();
      stopPreferences?.();
    };
  }, []);
  const accountName =
    existingProfile?.fullName ||
    existingProfile?.displayName ||
    getFirebaseAuth().currentUser?.displayName ||
    "";
  const accountEmail = existingProfile?.email || getFirebaseAuth().currentUser?.email || "";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const currentUser = getFirebaseAuth().currentUser;

    if (!location.label.trim()) {
      setStatus("Add your address or choose a location on the map before submitting.");
      return;
    }

    if (!currentUser) {
      setStatus(
        "Your session has expired. Please sign in again before submitting verification details.",
      );
      return;
    }

    if (!accountName.trim() || !accountEmail.trim()) {
      setStatus("Your account details are missing. Please sign in again and try the submission.");
      return;
    }

    try {
      setStatus("Submitting verification details…");
      const p = f.get("profileImage") as File;
      const a = f.get("proofOfAddress") as File;
      const id = f.get("governmentIdFile") as File;

      let governmentIdUrl: string | undefined;
      let profileImageUrl: string | undefined;
      let proofOfAddressUrl: string | undefined;

      try {
        if (id?.size) governmentIdUrl = await upload(id, "government-id");
      } catch (error) {
        console.error("Government ID upload failed", error);
        setStatus(mapFirebaseErrorMessage(error, "storage"));
        return;
      }

      try {
        if (p?.size) profileImageUrl = await upload(p, "profile");
      } catch (error) {
        console.error("Profile image upload failed", error);
        setStatus(mapFirebaseErrorMessage(error, "storage"));
        return;
      }

      try {
        if (a?.size) proofOfAddressUrl = await upload(a, "address-proof");
      } catch (error) {
        console.error("Proof of address upload failed", error);
        setStatus(mapFirebaseErrorMessage(error, "storage"));
        return;
      }

      try {
        const hasMapCoordinates = Boolean(location.latitude.trim() && location.longitude.trim());
        await submitOnboarding({
          role,
          fullName: accountName,
          phone: String(f.get("phone") || existingProfile?.phone || ""),
          address: location.label,
          latitude: hasMapCoordinates ? Number(location.latitude) : undefined,
          longitude: hasMapCoordinates ? Number(location.longitude) : undefined,
          governmentIdType: String(
            f.get("governmentIdType") || existingProfile?.governmentIdType || "",
          ),
          governmentIdNumber: String(
            f.get("governmentIdNumber") || existingProfile?.governmentIdNumber || "",
          ),
          governmentIdUrl,
          profileImageUrl,
          proofOfAddressUrl,
          experience:
            role === "operator"
              ? String(f.get("experience") || existingProfile?.experience || "") || undefined
              : undefined,
          notifications,
        });
        await currentUser.getIdToken(true);
      } catch (error) {
        console.error("Onboarding submission failed", error);
        setStatus(mapFirebaseErrorMessage(error, "onboarding"));
        return;
      }

      setStatus("");
      setToast("Submitted. Your dashboard will show pending review until an admin approves you.");
      const inviteToken = new URLSearchParams(window.location.search).get("invite");
      const nextPath = inviteToken
        ? `/invite/${encodeURIComponent(inviteToken)}`
        : role === "asset_owner"
          ? "/owner/equipment/new"
          : role === "operator"
            ? "/operator"
            : "/booking";
      window.setTimeout(() => router.replace(nextPath), 1400);
    } catch (error) {
      console.error("Onboarding submission crashed", error);
      setStatus(mapFirebaseErrorMessage(error, "onboarding"));
    }
  }
  return (
    <AuthFrame mode="onboarding">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-4 z-[70] max-w-sm border border-[#c9d8ca] bg-white px-5 py-4 text-sm font-semibold text-[#173c2b] shadow-lg"
        >
          {toast}
        </div>
      )}
      <PendingForm
        key={`${accountName}:${accountEmail}`}
        onSubmit={submit}
        className="mt-7 space-y-4"
      >
        {existingProfile?.verificationFeedback?.fields && (
          <section className="border border-[#ead8a7] bg-[#fff8e8] p-4">
            <h2 className="text-sm font-extrabold text-[#735319]">Requested corrections</h2>
            <ul className="mt-2 space-y-1 text-xs text-[#735319]">
              {Object.entries(existingProfile.verificationFeedback.fields).map(
                ([field, reason]) => (
                  <li key={field}>
                    <strong>{field.replaceAll(/([A-Z])/g, " $1")}:</strong> {String(reason)}
                  </li>
                ),
              )}
            </ul>
          </section>
        )}
        <div className="border border-[#c9d8ca] bg-[#eef5ed] p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#5e7065]">
            Selected role
          </p>
          <p className="mt-1 text-sm font-extrabold text-[#173c2b]">
            {roles.find((item) => item.id === role)?.title}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold">
            Full name
            <input
              value={accountName}
              readOnly
              aria-readonly="true"
              className="auth-input cursor-not-allowed bg-[#f3f6f2] text-[#5e7065]"
            />
          </label>
          <label className="text-xs font-bold">
            Account email
            <input
              type="email"
              value={accountEmail}
              readOnly
              aria-readonly="true"
              className="auth-input cursor-not-allowed bg-[#f3f6f2] text-[#5e7065]"
            />
          </label>
          <label className="text-xs font-bold">
            Phone
            <input
              required
              name="phone"
              defaultValue={existingProfile?.phone || ""}
              className="auth-input"
            />
          </label>
        </div>
        <LocationPicker
          value={location}
          onChange={setLocation}
          label="Residential or operating address"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold">
            Government ID
            <select
              required
              name="governmentIdType"
              defaultValue={existingProfile?.governmentIdType || "national_id"}
              className="auth-input cursor-pointer border-[#c9d8ca] bg-white text-[#173c2b] shadow-sm focus:border-[#2d8242] focus:ring-2 focus:ring-[#2d8242]/15"
            >
              <option value="national_id">National ID</option>
              <option value="drivers_license">Driver’s licence</option>
              <option value="voters_card">Voter’s card</option>
              <option value="passport">Passport</option>
            </select>
          </label>
          <label className="text-xs font-bold">
            ID number
            <input
              required
              name="governmentIdNumber"
              defaultValue={existingProfile?.governmentIdNumber || ""}
              className="auth-input"
            />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block rounded-lg border border-[#dce6dc] bg-[#f6f8f4] p-4 text-xs font-bold text-[#435247]">
            Profile image
            <input
              name="profileImage"
              type="file"
              accept="image/*"
              required={
                !existingProfile?.profileImageUrl ||
                Boolean(existingProfile?.verificationFeedback?.fields?.profileImage)
              }
              className="mt-2 block w-full cursor-pointer rounded-md border border-[#c9d8ca] bg-white px-2 py-2 text-xs font-normal text-[#435247] file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#173c2b] file:px-3 file:py-2 file:text-[11px] file:font-bold file:text-white hover:file:bg-[#245a40]"
            />
            {existingProfile?.profileImageUrl && (
              <span className="text-[10px] font-normal text-[#718078]">
                A profile image is already on file; upload a replacement only if requested.
              </span>
            )}
          </label>
          <label className="block rounded-lg border border-[#dce6dc] bg-[#f6f8f4] p-4 text-xs font-bold text-[#435247]">
            Proof of address
            <input
              name="proofOfAddress"
              type="file"
              accept="image/*,application/pdf"
              required={
                !existingProfile?.proofOfAddressUrl ||
                Boolean(existingProfile?.verificationFeedback?.fields?.proofOfAddress)
              }
              className="mt-2 block w-full cursor-pointer rounded-md border border-[#c9d8ca] bg-white px-2 py-2 text-xs font-normal text-[#435247] file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#173c2b] file:px-3 file:py-2 file:text-[11px] file:font-bold file:text-white hover:file:bg-[#245a40]"
            />
            {existingProfile?.proofOfAddressUrl && (
              <span className="text-[10px] font-normal text-[#718078]">
                Proof of address is already on file; upload a replacement only if requested.
              </span>
            )}
          </label>
        </div>
        <label className="block rounded-lg border border-[#dce6dc] bg-[#f6f8f4] p-4 text-xs font-bold text-[#435247]">
          Government ID upload
          <input
            name="governmentIdFile"
            type="file"
            accept="image/*,application/pdf"
            required={
              !existingProfile?.governmentIdUrl ||
              Boolean(existingProfile?.verificationFeedback?.fields?.governmentIdFile)
            }
            className="mt-2 block w-full cursor-pointer rounded-md border border-[#c9d8ca] bg-white px-2 py-2 text-xs font-normal text-[#435247] file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#173c2b] file:px-3 file:py-2 file:text-[11px] file:font-bold file:text-white hover:file:bg-[#245a40]"
          />
          {existingProfile?.governmentIdUrl && (
            <span className="text-[10px] font-normal text-[#718078]">
              An ID upload is already on file; replace it only if requested.
            </span>
          )}
        </label>
        {role === "operator" && (
          <label className="block text-xs font-bold">
            Relevant operating experience
            <textarea
              name="experience"
              defaultValue={existingProfile?.experience || ""}
              className="auth-input min-h-24 border-[#c9d8ca] bg-white shadow-sm focus:border-[#2d8242] focus:ring-2 focus:ring-[#2d8242]/15"
            />
          </label>
        )}
        <section className="rounded-lg border border-[#c9d8ca] bg-[#f6f8f4] p-4">
          <label className="flex items-center justify-between gap-4 text-xs font-bold text-[#435247]">
            Push and in-app notifications
            <input
              type="checkbox"
              checked={notifications}
              onChange={(event) => setNotifications(event.target.checked)}
              className="h-5 w-5 accent-[#2d8242]"
            />
          </label>
          <p className="mt-2 text-[10px] font-normal text-[#718078]">
            You can change this and other notification preferences later in Settings.
          </p>
        </section>
        {status && (
          <p
            role="status"
            className="rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
          >
            {status}
          </p>
        )}
        <PendingSubmitButton
          pendingLabel="Submitting for verification…"
          className="w-full rounded-lg bg-[#2d8242] px-4 py-3.5 text-sm font-extrabold text-white"
        >
          Submit for verification →
        </PendingSubmitButton>
        <p className="text-[11px] text-[#718078]">
          Equipment ownership proof is submitted separately when registering each asset.
        </p>
      </PendingForm>
    </AuthFrame>
  );
}
