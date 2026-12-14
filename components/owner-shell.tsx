"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  CalendarDays,
  CircleDollarSign,
  FileBarChart,
  FileSignature,
  Hammer,
  Inbox,
  LayoutDashboard,
  Mail,
  Menu,
  Bell,
  Settings,
  Tractor,
  UsersRound,
  X,
} from "lucide-react";
import { ProfileAvatar } from "@/components/profile-avatar";
import { LogoutButton } from "@/components/logout-button";
import { ProfileName } from "@/components/profile-name";
import { VerificationBanner } from "@/components/verification-banner";
import { IoTOwnerPoll } from "@/components/iot-owner-poll";
import { NotificationDock } from "@/components/notification-dock";
const links = [
  ["Overview", "/owner", LayoutDashboard],
  ["Request queue", "/owner/requests", Inbox],
  ["My equipment", "/owner/equipment", Tractor],
  ["Operators", "/owner/operators", UsersRound],
  ["Invitations", "/owner/invitations", Mail],
  ["Messages", "/owner/messages", Mail],
  ["Notifications", "/owner/notifications", Bell],
  ["Agreements", "/owner/agreements", FileSignature],
  ["Jobs & bookings", "/owner/jobs", CalendarDays],
  ["Earnings", "/owner/earnings", CircleDollarSign],
  ["Maintenance", "/owner/maintenance", Hammer],
  ["Reports", "/owner/reports", FileBarChart],
  ["Settings", "/owner/settings", Settings],
] as const;
export function OwnerShell({
  children,
  title,
  eyebrow = "Asset owner workspace",
}: Readonly<{ children: React.ReactNode; title: string; eyebrow?: string }>) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <>
      <div className="border-b border-[#edf1ed] p-5">
        <Link href="/owner" className="flex items-center gap-2 text-sm font-extrabold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#173c2b] text-xs text-white">
            S
          </span>
          SolarShare<span className="text-[#43a153]">X</span>
        </Link>
        <p className="mt-1 pl-9 text-[9px] font-bold uppercase tracking-widest text-[#43a153]">
          Asset owner workspace
        </p>
      </div>
      <nav className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3 text-xs font-semibold">
        {links.map(([label, href, Icon]) => (
          <Link
            key={label}
            href={href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${path === href || path.startsWith(`${href}/`) ? "bg-[#173c2b] text-white" : "text-[#5e7065] hover:bg-[#eef5ed]"}`}
          >
            <Icon size={16} />
            {label}
          </Link>
        ))}
      </nav>
      <LogoutButton />
      <Link
        href="/owner/settings"
        onClick={() => setOpen(false)}
        className="flex items-center gap-3 border-t border-[#edf1ed] p-4"
      >
        <ProfileAvatar initials="TA" />
        <span>
          <p className="text-xs font-bold">
            <ProfileName fallback="Owner" />
          </p>
          <p className="text-[10px] text-[#718078]">Settings & verification</p>
        </span>
      </Link>
    </>
  );
  return (
    <main className="min-h-screen bg-[#f6f8f4] font-[Montserrat,Arial,sans-serif] text-[#14241c]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-dvh max-h-dvh w-64 overflow-hidden border-r border-[#dce6dc] bg-white lg:flex lg:flex-col">
        {nav}
      </aside>
      {open && (
        <button
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-[#10281e]/35 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh max-h-dvh w-[min(19rem,88vw)] flex-col overflow-hidden border-r border-[#dce6dc] bg-white transition-transform lg:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex justify-end p-3">
          <button aria-label="Close navigation" onClick={() => setOpen(false)}>
            <X />
          </button>
        </div>
        {nav}
      </aside>
      <div className="lg:pl-64">
        <IoTOwnerPoll />
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#dce6dc] bg-white/95 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
              className="rounded-lg border border-[#dce6dc] p-2 lg:hidden"
            >
              <Menu size={20} />
            </button>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#43a153]">
                {eyebrow}
              </p>
              <h1 className="text-lg font-extrabold">{title}</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <NotificationDock href="/owner/notifications" />
            <ProfileAvatar initials="TA" className="h-8 w-8" />
          </div>
        </header>
        <div className="mx-auto max-w-[1500px] space-y-4 p-4 sm:p-6 lg:p-8">
          <VerificationBanner />
          {children}
        </div>
      </div>
    </main>
  );
}
