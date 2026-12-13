"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function OperatorProfile() {
  const router = useRouter();
  useEffect(() => router.replace("/operator/settings"), [router]);
  return null;
}
