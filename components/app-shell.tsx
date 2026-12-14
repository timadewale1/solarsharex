"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UsersRound,
  ShieldCheck,
  Tractor,
  ClipboardList,
  MessagesSquare,
  FileSignature,
  BarChart3,
  Bell,
  Banknote,
  CreditCard,
  ChartNoAxesCombined,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { AdminDemoBanner } from "@/components/admin-demo-mode";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { NotificationDock } from "@/components/notification-dock";
const adminLinks = [
  ["Overview", "/admin", LayoutDashboard],
  ["Users", "/admin/users", UsersRound],
  ["Verification", "/admin/verification", ShieldCheck],
  ["Equipment", "/admin/equipment", Tractor],
  ["Requests", "/admin/requests", ClipboardList],
  ["Messages", "/admin/messages", MessagesSquare],
  ["Agreements", "/admin/agreements", FileSignature],
  ["Payments", "/admin/payments", CreditCard],
  ["Payouts", "/admin/payouts", Banknote],
  ["Wallets", "/admin/wallets", BarChart3],
  ["Platform ledger", "/admin/ledger", ChartNoAxesCombined],
  ["Farmers", "/admin/farmers", UsersRound],
  ["Invitations", "/admin/invitations", FileSignature],
  ["Work logs", "/admin/work-logs", ClipboardList],
  ["Reports", "/admin/reports", BarChart3],
  ["Notifications", "/admin/notifications", Bell],
] as const;
export function AppShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const path = usePathname();
  const router = useRouter();
  const isAdmin = path.startsWith("/admin");
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  async function logout() {
    try {
      await signOut(getFirebaseAuth());
      router.replace("/auth/signin");
    } catch {
      setLogoutError("Logout failed. Please try again.");
    }
  }
  if (!isAdmin)
    return (
      <div className="min-h-screen">
        <header className="border-b border-[var(--line)] bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            <Link href="/" className="font-extrabold tracking-tight text-[var(--ink)]">
              SolarShare<span className="text-[var(--brand)]">X</span>
            </Link>
            <nav className="flex items-center gap-3 text-xs font-semibold sm:gap-5 sm:text-sm">
              <Link href="/operator" className="hidden text-[var(--muted)] sm:inline">
                Operator view
              </Link>
              <Link href="/admin" className="hidden text-[var(--muted)] sm:inline">
                Admin view
              </Link>
              <Link
                href="/auth/signup"
                className="rounded-md bg-[var(--brand)] px-3 py-2 text-white"
              >
                Get started
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    );
  const nav = (
    <>
      <div className="border-b border-[#edf1ed] p-5">
        <Link href="/admin" className="flex items-center gap-2 text-sm font-extrabold">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#173c2b] text-xs text-white">
            S
          </span>
          SolarShare<span className="text-[#43a153]">X</span>
        </Link>
        <p className="mt-1 pl-9 text-[9px] font-bold uppercase tracking-widest text-[#43a153]">
          Admin operations
        </p>
      </div>
      <div className="mx-4 mt-5 rounded-lg bg-[#eef5ed] p-3">
        <p className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">Access level</p>
        <p className="mt-1 text-xs font-bold text-[#28743b]">Super administrator</p>
      </div>
      <nav className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3 text-xs font-semibold">
        {adminLinks.map(([label, href, Icon]) => (
          <Link
            key={label}
            href={href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${path === href || (href !== "/admin" && path.startsWith(`${href}/`)) ? "bg-[#173c2b] text-white" : "text-[#5e7065] hover:bg-[#eef5ed]"}`}
          >
            <Icon size={16} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-[#edf1ed] p-4">
        <p className="text-[10px] text-[#718078]">Platform operations</p>
        {logoutError && (
          <p role="status" className="mt-2 text-[10px] text-red-700">
            {logoutError}
          </p>
        )}
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-3 flex w-full items-center gap-2 border border-[#dce6dc] px-3 py-2 text-xs font-bold text-[#435247] hover:bg-[#eef5ed]"
        >
          <LogOut size={15} aria-hidden="true" />
          Log out
        </button>
      </div>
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#dce6dc] bg-white/95 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
              className="rounded-lg border border-[#dce6dc] p-2 lg:hidden"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-lg font-extrabold">Super-admin workspace</h1>
          </div>
          <div className="flex items-center gap-3">
            <NotificationDock href="/admin/notifications" />
            {path === "/admin" && (
              <button
                type="button"
                onClick={() => {
                  if (window.history.length > 1) router.back();
                  else router.push("/admin");
                }}
                className="border border-[#dce6dc] px-3 py-2 text-xs font-bold text-[#435247] hover:bg-[#eef5ed]"
              >
                Back
              </button>
            )}
          </div>
        </header>
        <AdminDemoBanner />
        <div className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">{children}</div>
      </div>
    </main>
  );
}
