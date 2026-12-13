"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseAuth, getFirebaseFirestore } from "@/lib/firebase/client";
import { EquipmentImage } from "@/components/equipment-image";
export function LiveOperatorEquipment() {
  const [items, setItems] = useState<any[]>([]);
  const [msg, setMsg] = useState("Getting assigned equipment…");
  useEffect(() => {
    try {
      const uid = getFirebaseAuth().currentUser?.uid;
      if (!uid) {
        setMsg("Sign in to view assigned equipment.");
        return;
      }
      return onSnapshot(
        query(collection(getFirebaseFirestore(), "equipment"), where("operatorId", "==", uid)),
        (s) => {
          setItems(s.docs.map((d) => ({ id: d.id, ...d.data() })));
          setMsg("");
        },
        () => setMsg("Unable to load assigned equipment."),
      );
    } catch {
      setMsg("Sign in to view assigned equipment.");
    }
  }, []);
  return !items.length ? (
    <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
      {msg}
    </div>
  ) : (
    <div className="grid gap-4 md:grid-cols-3">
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
          <div className="p-5">
            <span className="rounded-full bg-[#eef5ed] px-2 py-1 text-[10px] font-bold text-[#236d37]">
              {item.status || "Assigned"}
            </span>
            <h3 className="mt-4 text-sm font-extrabold">{item.name}</h3>
            <p className="mt-1 text-xs text-[#718078]">
              {item.type} · {item.specification}
            </p>
            <p className="mt-4 text-xs text-[#718078]">⌖ {item.location || "Location pending"}</p>
            <Link
              href={`/operator/equipment/${item.id}`}
              className="mt-5 block text-xs font-bold text-[#2d8242]"
            >
              View details →
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
