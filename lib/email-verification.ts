export const EMAIL_VERIFICATION_RESEND_DELAY_MS = 60_000;

const signupRoles = new Set(["asset_owner", "operator", "booking_agent"]);

export function emailVerificationSentAtKey(uid: string): string {
  return `solarsharex_email_verification_sent_${uid}`;
}

export function emailVerificationRoleKey(uid: string): string {
  return `solarsharex_email_verification_role_${uid}`;
}

export function emailVerificationInviteKey(uid: string): string {
  return `solarsharex_email_verification_invite_${uid}`;
}

export function buildEmailVerificationPath(role: string, inviteToken?: string | null): string {
  const params = new URLSearchParams();
  if (signupRoles.has(role)) params.set("role", role);
  if (inviteToken) params.set("invite", inviteToken);
  const query = params.toString();
  return `/auth/verify-email${query ? `?${query}` : ""}`;
}
