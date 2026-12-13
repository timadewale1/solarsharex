"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { EquipmentImage } from "@/components/equipment-image";
type Item = {
  id: string;
  name?: string;
  type?: string;
  specification?: string;
  location?: string;
  status?: string;
  imageUrl?: string;
};
export function LiveEquipmentList({ ownerId }: { ownerId?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [msg, setMsg] = useState("Getting your equipment…");
  useEffect(() => {
    try {
      const uid = ownerId || getFirebaseAuth().currentUser?.uid;
      if (!uid) {
        setMsg("Sign in to view your equipment.");
        return;
      }
      const q = query(collection(getFirebaseFirestore(), "equipment"), where("ownerId", "==", uid));
      return onSnapshot(
        q,
        (s) => {
          setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item));
          setMsg("");
        },
        () => setMsg("We couldn’t load your equipment. Please refresh and try again."),
      );
    } catch {
      setMsg("Sign in to view your equipment.");
    }
  }, [ownerId]);
  if (!items.length)
    return (
      <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
        {msg || "No equipment registered yet."}
        <Link href="/owner/equipment/new" className="mt-3 inline-block font-bold text-[#2d8242]">
          Add equipment →
        </Link>
      </div>
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <article
          key={item.id}
          className="overflow-hidden rounded-xl border border-[#dce6dc] bg-white"
        >
          <div className="h-40">
            <EquipmentImage
              equipmentId={item.id}
              src={item.imageUrl}
              alt={item.name || "Equipment"}
            />
          </div>
          <div className="p-4">
            <p className="text-sm font-extrabold">{item.name || "Unnamed equipment"}</p>
            <p className="mt-1 text-xs text-[#718078]">
              {item.type} · {item.specification}
            </p>
            <p className="mt-3 text-xs text-[#52675a]">⌖ {item.location || "Location pending"}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="rounded-full bg-[#eef5ed] px-2 py-1 text-[10px] font-bold text-[#28743b]">
                {item.status || "Available"}
              </span>
              <Link
                href={`/owner/equipment/${item.id}`}
                className="text-xs font-bold text-[#2d8242]"
              >
                View details →
              </Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
