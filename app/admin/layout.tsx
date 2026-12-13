import type { ReactNode } from "react";
import { AdminDemoProvider } from "@/components/admin-demo-mode";

export default function AdminLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AdminDemoProvider>{children}</AdminDemoProvider>;
}
