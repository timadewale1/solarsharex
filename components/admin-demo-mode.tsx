"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type AdminDemoContextValue = {
  demoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
};

const AdminDemoContext = createContext<AdminDemoContextValue | null>(null);

export function AdminDemoProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [demoMode, setDemoMode] = useState(process.env.NODE_ENV !== "production");

  return (
    <AdminDemoContext.Provider value={{ demoMode, setDemoMode }}>
      {children}
    </AdminDemoContext.Provider>
  );
}

export function useAdminDemo() {
  const context = useContext(AdminDemoContext);
  if (!context) {
    throw new Error("useAdminDemo must be used inside AdminDemoProvider");
  }
  return context;
}

export function AdminDemoBanner() {
  const { demoMode, setDemoMode } = useAdminDemo();

  return (
    <div
      aria-live="polite"
      className={`flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 ${demoMode ? "border-[#ead8a7] bg-[#fff8e8]" : "border-[#c9dfce] bg-[#eef5ed]"}`}
    >
      <p className="text-xs font-semibold text-[#435247]">
        {demoMode
          ? "You are viewing sample platform activity. Changes are unavailable in this view."
          : "You are viewing current platform activity."}
      </p>
      <button
        type="button"
        aria-pressed={demoMode}
        onClick={() => setDemoMode(!demoMode)}
        className="w-fit border border-[#aab8ac] bg-white px-3 py-2 text-xs font-bold text-[#173c2b] hover:bg-[#f6f8f4]"
      >
        {demoMode ? "View current activity" : "View sample activity"}
      </button>
    </div>
  );
}
