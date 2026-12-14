export function getRoleNotificationsPath(role: unknown): string | null {
  if (role === "asset_owner") return "/owner/notifications";
  if (role === "operator") return "/operator/notifications";
  if (role === "booking_agent") return "/booking/notifications";
  if (role === "admin" || role === "operations" || role === "superadmin")
    return "/admin/notifications";
  return null;
}
