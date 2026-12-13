"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";

export function ProfileName({ fallback }: { fallback: string }) {
  const [name, setName] = useState(fallback);
  useEffect(() => {
    try {
      const uid = getFirebaseAuth().currentUser?.uid;
      if (!uid) return;
      return onSnapshot(doc(getFirebaseFirestore(), "users", uid), (snapshot) => {
        const record = snapshot.data();
        setName(String(record?.fullName || record?.displayName || fallback));
      });
    } catch {
      setName(fallback);
    }
  }, [fallback]);
  return <>{name}</>;
}
