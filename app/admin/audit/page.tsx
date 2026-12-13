import { redirect } from "next/navigation";

export default function DisabledAdminAudit() {
  redirect("/admin/requests");
}
