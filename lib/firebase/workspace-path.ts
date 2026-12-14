const userWorkspacePaths: Readonly<Record<string, string>> = {
  asset_owner: "/owner",
  operator: "/operator",
  booking_agent: "/booking",
};

const adminRoles = new Set(["admin", "operations", "superadmin"]);

export function getWorkspacePath(role: string | undefined): string {
  if (role && adminRoles.has(role)) return "/admin";
  return getNonAdminWorkspacePath(role);
}

export function getNonAdminWorkspacePath(role: string | undefined): string {
  return role ? (userWorkspacePaths[role] ?? "/onboarding") : "/onboarding";
}
