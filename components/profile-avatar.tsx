"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function ProfileAvatar({
  initials,
  className = "h-8 w-8",
}: {
  initials: string;
  className?: string;
}) {
  const [url, setUrl] = useState("");
  const [failedUrl, setFailedUrl] = useState("");
  useEffect(() => {
    try {
      const uid = getFirebaseAuth().currentUser?.uid;
      if (!uid) return;
      return onSnapshot(
        doc(getFirebaseFirestore(), "users", uid),
        (snapshot) => {
          setUrl(String(snapshot.data()?.profileImageUrl || ""));
          setFailedUrl("");
        },
        snapshotErrorHandler(
          'components/profile-avatar.tsx doc(getFirebaseFirestore(), "users", uid)',
        ),
      );
    } catch {}
  }, []);
  return url && failedUrl !== url ? (
    <img
      src={url}
      alt="Profile"
      onError={() => setFailedUrl(url)}
      className={`${className} rounded-full object-cover`}
    />
  ) : (
    <span
      className={`${className} flex items-center justify-center rounded-full bg-[#173c2b] text-xs font-bold text-white`}
    >
      {initials}
    </span>
  );
}
