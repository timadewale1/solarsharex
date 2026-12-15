"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseFirestore } from "@/lib/firebase/client";
import { snapshotErrorHandler } from "@/lib/firebase/snapshot-error";
export function EquipmentImage({
  equipmentId,
  src,
  alt,
}: {
  equipmentId?: string;
  src?: string;
  alt: string;
}) {
  const [url, setUrl] = useState(src || "");
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    setUrl(src || "");
    setUnavailable(false);
    if (!equipmentId) return;
    try {
      return onSnapshot(
        doc(getFirebaseFirestore(), "equipment", equipmentId),
        (s) => {
          setUrl(String(s.data()?.imageUrl || src || ""));
          setUnavailable(false);
        },
        snapshotErrorHandler(
          'components/equipment-image.tsx doc(getFirebaseFirestore(), "equipment", equipmentId)',
        ),
      );
    } catch {}
  }, [equipmentId, src]);
  return url && !unavailable ? (
    <img
      src={url}
      alt={alt}
      onError={() => setUnavailable(true)}
      className="h-full w-full object-cover"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-[#dfeee0] text-xs font-bold text-[#28743b]">
      {url ? "Image preview unavailable" : "No equipment image"}
    </div>
  );
}
