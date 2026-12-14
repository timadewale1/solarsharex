"use client";

import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { LocationPicker } from "@/components/location-picker";
import { PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import { submitOnboarding, updateWorkspaceProfile } from "@/lib/booking-actions";
import { getFirebaseAuth, getFirebaseFirestore, getFirebaseStorage } from "@/lib/firebase/client";
import { mapFirebaseErrorMessage } from "@/lib/firebase/error-messages";

type Profile = Record<string, any>;
type Role = "asset_owner" | "operator" | "booking_agent";

const roleForTitle: Record<string, Role> = {
  Owner: "asset_owner",
  Operator: "operator",
  "Booking agent": "booking_agent",
};

const correctionLabels: Record<string, string> = {
  fullName: "Full name",
  phone: "Phone",
  address: "Address",
  governmentIdType: "Government ID type",
  governmentIdNumber: "Government ID number",
  governmentIdFile: "Government ID upload",
  proofOfAddress: "Proof of address",
  profileImage: "Profile image",
};

function displayValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value : "Not provided";
}

function displayDate(value: any) {
  const date = value?.toDate?.() ?? (value ? new Date(value) : null);
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    : "Not submitted";
}

async function uploadOnboardingFile(uid: string, file: File, name: string) {
  const target = ref(getFirebaseStorage(), `onboarding/${uid}/${Date.now()}-${name}`);
  await uploadBytes(target, file);
  return getDownloadURL(target);
}

export function WorkspaceProfileForm({
  title,
  showExperience = false,
}: {
  title: string;
  showExperience?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Profile>({});
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState({ label: "", latitude: "", longitude: "" });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let stopProfile: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(getFirebaseAuth(), (user) => {
      stopProfile?.();
      if (!user) {
        setProfile(null);
        setDraft({});
        setEmail("");
        return;
      }
      setEmail(user.email || "");
      stopProfile = onSnapshot(
        doc(getFirebaseFirestore(), "users", user.uid),
        (snapshot) => {
          const next = snapshot.exists() ? snapshot.data() : {};
          setProfile(next);
          if (!editing) {
            setDraft(next);
            setLocation({
              label: String(next.address || ""),
              latitude: String(next.latitude ?? ""),
              longitude: String(next.longitude ?? ""),
            });
          }
        },
        (error) => {
          console.error("Could not load workspace profile", error);
          setMessage("Your profile could not be loaded. Please refresh and try again.");
        },
      );
    });
    return () => {
      stopAuth();
      stopProfile?.();
    };
  }, [editing]);

  const feedbackFields = profile?.verificationFeedback?.fields || {};
  const correctionKeys = Object.keys(feedbackFields);
  const canResubmit =
    (profile?.verificationStatus === "rejected" ||
      profile?.onboardingStatus === "needs_resubmission") &&
    correctionKeys.length > 0;
  const role = (profile?.role || roleForTitle[title]) as Role;
  const verificationStatus =
    profile?.verificationStatus === "approved"
      ? "Approved"
      : profile?.verificationStatus === "rejected" ||
          profile?.onboardingStatus === "needs_resubmission"
        ? "Corrections requested"
        : "Pending review";

  function cancelEditing() {
    setDraft(profile || {});
    setLocation({
      label: String(profile?.address || ""),
      latitude: String(profile?.latitude ?? ""),
      longitude: String(profile?.longitude ?? ""),
    });
    setEditing(false);
    setMessage("");
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const user = getFirebaseAuth().currentUser;
    const form = formRef.current;
    if (!user || !form || !profile) {
      setMessage("Sign in again before updating your profile.");
      return;
    }

    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const resubmit = submitter?.value === "resubmit";
    if (resubmit && !canResubmit) {
      setMessage(
        "Verification details can only be resubmitted after an admin requests corrections.",
      );
      return;
    }

    const formData = new FormData(form);
    const fullName = String(formData.get("fullName") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const address = location.label.trim();
    if (!fullName || !phone || !address) {
      setMessage("Enter your name, phone number, and address before saving.");
      return;
    }

    const addressChanged = address !== String(profile.address || "").trim();
    const addressProofFile = formData.get("addressProofFile") as File;
    if (addressChanged && !addressProofFile?.size && !resubmit) {
      setMessage("Upload a new proof of address when you change your address.");
      return;
    }

    setSaving(true);
    setMessage(resubmit ? "Saving profile and resubmitting corrections…" : "Saving profile…");
    try {
      const profileImageFile = formData.get("profileImage") as File;
      const profileImageUrl = profileImageFile?.size
        ? await uploadOnboardingFile(user.uid, profileImageFile, "profile")
        : profile.profileImageUrl;
      const experience = showExperience
        ? String(formData.get("experience") || "").trim()
        : profile.experience;
      const latitude = location.latitude.trim() ? Number(location.latitude) : null;
      const longitude = location.longitude.trim() ? Number(location.longitude) : null;
      const updatedAddressProofUrl = addressProofFile?.size
        ? await uploadOnboardingFile(user.uid, addressProofFile, "address-proof")
        : profile.proofOfAddressUrl;

      await updateWorkspaceProfile({
        fullName,
        phone,
        address,
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
        ...(showExperience ? { experience } : {}),
        ...(profileImageUrl ? { profileImageUrl } : {}),
        ...(updatedAddressProofUrl ? { proofOfAddressUrl: updatedAddressProofUrl } : {}),
      });

      const updatedProfile = {
        ...profile,
        fullName,
        phone,
        address,
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
        ...(showExperience ? { experience } : {}),
        ...(profileImageUrl ? { profileImageUrl } : {}),
        ...(updatedAddressProofUrl ? { proofOfAddressUrl: updatedAddressProofUrl } : {}),
      };

      if (resubmit) {
        const governmentIdFile = formData.get("governmentIdFile") as File;
        const proofOfAddressFile = formData.get("proofOfAddress") as File;
        if (feedbackFields.governmentIdFile && !governmentIdFile?.size) {
          setMessage("Upload a replacement government ID file requested by the admin.");
          return;
        }
        if (feedbackFields.proofOfAddress && !proofOfAddressFile?.size) {
          setMessage("Upload replacement proof of address requested by the admin.");
          return;
        }

        const governmentIdUrl = governmentIdFile?.size
          ? await uploadOnboardingFile(user.uid, governmentIdFile, "government-id")
          : profile.governmentIdUrl;
        const proofOfAddressUrl = proofOfAddressFile?.size
          ? await uploadOnboardingFile(user.uid, proofOfAddressFile, "address-proof")
          : updatedAddressProofUrl;
        const governmentIdType = String(
          formData.get("governmentIdType") || profile.governmentIdType || "",
        );
        const governmentIdNumber = String(
          formData.get("governmentIdNumber") || profile.governmentIdNumber || "",
        );

        await submitOnboarding({
          role,
          fullName,
          phone,
          address,
          latitude: latitude !== null && Number.isFinite(latitude) ? latitude : undefined,
          longitude: longitude !== null && Number.isFinite(longitude) ? longitude : undefined,
          governmentIdType,
          governmentIdNumber,
          governmentIdUrl,
          profileImageUrl,
          proofOfAddressUrl,
          experience: showExperience ? experience : undefined,
        });
        await user.getIdToken(true);
        Object.assign(updatedProfile, {
          governmentIdType,
          governmentIdNumber,
          governmentIdUrl,
          proofOfAddressUrl,
          verificationStatus: "pending",
          onboardingStatus: "pending_review",
          verificationFeedback: null,
        });
      }

      setProfile(updatedProfile);
      setDraft(updatedProfile);
      setEditing(false);
      setMessage(resubmit ? "Profile saved and verification resubmitted." : "Profile updated.");
    } catch (error) {
      console.error("Profile update failed", error);
      setMessage(mapFirebaseErrorMessage(error, resubmit ? "onboarding" : "callable"));
    } finally {
      setSaving(false);
    }
  }

  if (!profile) {
    return (
      <section className="border border-[#dce6dc] bg-white p-6 text-sm text-[#718078]">
        Getting your profile…
      </section>
    );
  }

  const name = profile.fullName || profile.displayName || "Your profile";
  const initials = String(name)
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const detailClass = "rounded-xl border border-[#e3e9e3] bg-[#f8faf7] p-4";
  const inputClass = "auth-input";

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-[#dce6dc] pb-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold">{title} profile</h2>
          <p className="mt-1 text-sm text-[#718078]">Your account and onboarding information</p>
        </div>
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setDraft(profile);
              setLocation({
                label: String(profile.address || ""),
                latitude: String(profile.latitude ?? ""),
                longitude: String(profile.longitude ?? ""),
              });
              setEditing(true);
              setMessage("");
            }}
            className="rounded-lg border border-[#c9d8ca] px-4 py-2.5 text-xs font-bold text-[#173c2b] hover:bg-[#f2f6f1]"
          >
            Edit profile
          </button>
        ) : (
          <button
            type="button"
            onClick={cancelEditing}
            disabled={saving}
            className="rounded-lg border border-[#c9d8ca] px-4 py-2.5 text-xs font-bold text-[#173c2b] disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </header>

      {editing ? (
        <PendingForm
          id="workspace-profile-form"
          ref={formRef}
          onSubmit={saveProfile}
          className="space-y-5"
        >
          <section className="rounded-2xl border border-[#dce6dc] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex flex-wrap items-center gap-4 border-b border-[#e8eee8] pb-5">
              {profile.profileImageUrl ? (
                <img
                  src={profile.profileImageUrl}
                  alt="Profile picture"
                  className="h-20 w-20 rounded-full border border-[#dce6dc] object-cover"
                />
              ) : (
                <div
                  aria-label="No profile picture uploaded"
                  className="h-20 w-20 rounded-full bg-[#e9eee9]"
                />
              )}
              <label className="min-w-0 flex-1 text-xs font-bold text-[#435247]">
                Profile picture
                <input
                  name="profileImage"
                  type="file"
                  accept="image/*"
                  className="mt-2 block w-full text-xs font-normal"
                />
              </label>
            </div>
            <h3 className="font-extrabold">Profile details</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-bold">
                Full name
                <input
                  name="fullName"
                  required
                  value={draft.fullName || draft.displayName || ""}
                  onChange={(event) => setDraft({ ...draft, fullName: event.target.value })}
                  className={inputClass}
                />
                {feedbackFields.fullName && (
                  <span className="mt-1 block font-normal text-[#a33d31]">
                    Review team: {feedbackFields.fullName}
                  </span>
                )}
              </label>
              <label className="text-xs font-bold">
                Account email
                <input value={email} readOnly className={`${inputClass} bg-[#f3f6f2]`} />
              </label>
              <label className="text-xs font-bold">
                Phone
                <input
                  name="phone"
                  required
                  value={draft.phone || ""}
                  onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                  className={inputClass}
                />
                {feedbackFields.phone && (
                  <span className="mt-1 block font-normal text-[#a33d31]">
                    Review team: {feedbackFields.phone}
                  </span>
                )}
              </label>
              {showExperience && (
                <label className="text-xs font-bold sm:col-span-2">
                  Relevant operating experience
                  <textarea
                    name="experience"
                    value={draft.experience || ""}
                    onChange={(event) => setDraft({ ...draft, experience: event.target.value })}
                    className={`${inputClass} min-h-24`}
                  />
                </label>
              )}
            </div>
            <div className="mt-4">
              <LocationPicker
                value={location}
                onChange={(value) => {
                  setLocation(value);
                  setDraft({ ...draft, address: value.label });
                }}
                label="Residential or operating address"
              />
              {feedbackFields.address && (
                <p className="mt-1 text-xs text-[#a33d31]">
                  Review team: {feedbackFields.address}
                </p>
              )}
              {location.label.trim() !== String(profile.address || "").trim() && (
                <label className="mt-4 block text-xs font-bold text-[#435247]">
                  New proof of address
                  <span className="mt-1 block font-normal text-[#718078]">
                    Required when you change your address.
                  </span>
                  <input
                    name="addressProofFile"
                    type="file"
                    accept="image/*,application/pdf"
                    className="mt-2 block w-full text-xs font-normal"
                  />
                </label>
              )}
            </div>
          </section>

          {canResubmit && (
            <section className="rounded-2xl border border-[#dce6dc] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div>
                  <h3 className="font-extrabold">Verification details</h3>
                  <p className="mt-1 text-xs text-[#718078]">
                    These details are locked unless an admin requests a correction.
                  </p>
                </div>
                {canResubmit && (
                  <span className="w-fit bg-[#fff4dd] px-3 py-1.5 text-[10px] font-bold text-[#8b5d12]">
                    Corrections requested
                  </span>
                )}
              </div>
              {correctionKeys.length > 0 && (
                <div className="mt-4 space-y-2 border-l-2 border-[#c77927] bg-[#fff8ec] p-3">
                  {correctionKeys.map((key) => (
                    <p key={key} className="text-xs text-[#704b16]">
                      <strong>{correctionLabels[key] || key}:</strong> {String(feedbackFields[key])}
                    </p>
                  ))}
                </div>
              )}
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-bold">
                  Government ID type
                  <select
                    name="governmentIdType"
                    disabled={!feedbackFields.governmentIdType}
                    value={draft.governmentIdType || "national_id"}
                    onChange={(event) =>
                      setDraft({ ...draft, governmentIdType: event.target.value })
                    }
                    className={`${inputClass} disabled:bg-[#f3f6f2]`}
                  >
                    <option value="national_id">National ID</option>
                    <option value="drivers_license">Driver’s licence</option>
                    <option value="voters_card">Voter’s card</option>
                    <option value="passport">Passport</option>
                  </select>
                </label>
                <label className="text-xs font-bold">
                  Government ID number
                  <input
                    name="governmentIdNumber"
                    disabled={!feedbackFields.governmentIdNumber}
                    value={draft.governmentIdNumber || ""}
                    onChange={(event) =>
                      setDraft({ ...draft, governmentIdNumber: event.target.value })
                    }
                    className={`${inputClass} disabled:bg-[#f3f6f2]`}
                  />
                </label>
                <label className="text-xs font-bold">
                  Replace government ID upload
                  <input
                    name="governmentIdFile"
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={!feedbackFields.governmentIdFile}
                    className="mt-2 block w-full text-xs font-normal disabled:opacity-50"
                  />
                </label>
                <label className="text-xs font-bold">
                  Replace proof of address
                  <input
                    name="proofOfAddress"
                    type="file"
                    accept="image/*,application/pdf"
                    disabled={!feedbackFields.proofOfAddress}
                    className="mt-2 block w-full text-xs font-normal disabled:opacity-50"
                  />
                </label>
              </div>
            </section>
          )}

          <div className="flex flex-wrap gap-3">
            <PendingSubmitButton
              value="save"
              disabled={saving}
              pendingLabel="Saving profile…"
              className="rounded-lg bg-[#2d8242] px-5 py-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save profile"}
            </PendingSubmitButton>
            {canResubmit && (
              <PendingSubmitButton
                value="resubmit"
                disabled={saving}
                pendingLabel="Saving and resubmitting verification…"
                className="rounded-lg border border-[#2d8242] px-5 py-3 text-xs font-bold text-[#2d8242] disabled:opacity-50"
              >
                Save and resubmit verification
              </PendingSubmitButton>
            )}
          </div>
        </PendingForm>
      ) : (
        <section className="rounded-2xl border border-[#dce6dc] bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-4 border-b border-[#e8eee8] pb-5">
            {profile.profileImageUrl ? (
              <img
                src={profile.profileImageUrl}
                alt="Profile picture"
                className="h-20 w-20 rounded-full border border-[#dce6dc] object-cover"
              />
            ) : (
              <div
                aria-label="No profile picture uploaded"
                className="h-20 w-20 rounded-full bg-[#e9eee9]"
              />
            )}
            <h3 className="font-extrabold">Profile details</h3>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className={detailClass}>
              <dt className="text-[10px] font-bold uppercase text-[#718078]">Full name</dt>
              <dd className="mt-1 break-words text-sm font-semibold">{displayValue(name)}</dd>
            </div>
            <div className={detailClass}>
              <dt className="text-[10px] font-bold uppercase text-[#718078]">Account email</dt>
              <dd className="mt-1 break-words text-sm font-semibold">{displayValue(email)}</dd>
            </div>
            <div className={detailClass}>
              <dt className="text-[10px] font-bold uppercase text-[#718078]">Phone</dt>
              <dd className="mt-1 break-words text-sm font-semibold">
                {displayValue(profile.phone)}
              </dd>
            </div>
            <div className={detailClass}>
              <dt className="text-[10px] font-bold uppercase text-[#718078]">Address</dt>
              <dd className="mt-1 break-words text-sm font-semibold">
                {displayValue(profile.address)}
              </dd>
            </div>
            {showExperience && (
              <div className={`${detailClass} sm:col-span-2`}>
                <dt className="text-[10px] font-bold uppercase text-[#718078]">Experience</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-semibold">
                  {displayValue(profile.experience)}
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}
      <section id="verification" className="rounded-2xl border border-[#dce6dc] bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold">Verification</h3>
            <p className="mt-1 text-xs text-[#718078]">
              Submitted {displayDate(profile.submittedAt)}
            </p>
          </div>
          <span
            className={`px-3 py-1.5 text-xs font-bold ${verificationStatus === "Approved" ? "bg-[#e7f4e9] text-[#28743b]" : verificationStatus === "Corrections requested" ? "bg-[#fff4dd] text-[#8b5d12]" : "bg-[#eef2ed] text-[#5e7065]"}`}
          >
            {verificationStatus}
          </span>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className={detailClass}>
            <dt className="text-[10px] font-bold uppercase text-[#718078]">Government ID type</dt>
            <dd className="mt-1 text-sm font-semibold">
              {displayValue(String(profile.governmentIdType || "").replaceAll("_", " "))}
            </dd>
          </div>
          <div className={detailClass}>
            <dt className="text-[10px] font-bold uppercase text-[#718078]">Government ID number</dt>
            <dd className="mt-1 break-words text-sm font-semibold">
              {displayValue(profile.governmentIdNumber)}
            </dd>
          </div>
          {[
            ["Government ID upload", profile.governmentIdUrl],
            ["Proof of address", profile.proofOfAddressUrl],
          ].map(([label, url]) => (
            <div className={detailClass} key={label}>
              <dt className="text-[10px] font-bold uppercase text-[#718078]">{label}</dt>
              <dd className="mt-2 text-sm font-semibold">
                {url ? (
                  <a
                    href={String(url)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#28743b] underline"
                  >
                    View submitted document
                  </a>
                ) : (
                  "Not submitted"
                )}
              </dd>
            </div>
          ))}
        </dl>
        {correctionKeys.length > 0 && (
          <div className="mt-4 space-y-2 border-l-2 border-[#c77927] bg-[#fff8ec] p-4">
            <p className="text-xs font-extrabold text-[#704b16]">
              Review feedback{canResubmit ? " · resubmission requested" : ""}
            </p>
            {correctionKeys.map((key) => (
              <p key={key} className="text-xs text-[#704b16]">
                <strong>{correctionLabels[key] || key}:</strong> {String(feedbackFields[key])}
              </p>
            ))}
          </div>
        )}
      </section>

      {message && (
        <p
          role="status"
          aria-live="polite"
          className="border border-[#dce6dc] bg-white p-3 text-xs font-semibold text-[#28743b]"
        >
          {message}
        </p>
      )}
    </section>
  );
}
