"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function BookingProfile() {
  const router = useRouter();
  useEffect(() => router.replace("/booking/settings"), [router]);
  return null;
}
