import { redirect } from "next/navigation";

export default function LegacyAdminOperations() {
  redirect("/admin/requests");
}
