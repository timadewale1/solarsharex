# Admin Login and First Onboarding Submission Design

## Intent

Give platform administrators a dedicated sign-in entry point and let a normal
user's legitimate first-time onboarding submission succeed when their profile
contains only its role. Admins do not use or enter the normal user onboarding
flow. The existing Firebase project and role-based workspace isolation remain
the source of truth.

## Goals

- Visiting `/admin` while signed out leads to `/admin/login`.
- `/admin/login` uses Firebase email/password authentication and has no signup or
  password-reset links.
- Only the existing trusted admin roles (`admin`, `operations`, `superadmin`)
  can enter the admin shell; other signed-in users are routed to their own
  workspace.
- UID `YWJudb0jaTbA7D586QaUsfD9gBG2` receives the `admin` role in its Firebase
  custom claims and user profile, with all unrelated claims, profile fields,
  equipment, and other records preserved.
- An existing role-only profile does not count as an onboarding submission.
  Existing role mismatches and previously submitted verification records remain
  protected. This correction applies only to normal-user onboarding; admin
  accounts use the separate admin login and never enter onboarding.

## Non-goals

- Create a second identity provider, admin signup, or password-reset flow.
- Delete or migrate user-owned equipment, verification evidence, or other
  records when changing the target account's role.
- Change role assignment for other users or loosen server-side authorization.
- Claim that the target account's live profile caused the reported error without
  reading that profile.

## Existing state and constraints

- Firebase email/password auth is used by the shared sign-in page.
- `WorkspaceGuard` currently sends all signed-out protected routes to the shared
  sign-in page. Its admin branch checks authentication, while
  `AdminWorkspaceGate` separately requires an admin-like custom claim.
- The shared sign-in page exposes signup and password-reset links.
- Signup stores the requested role in local storage; the legal-consent callable
  writes a profile without a role.
- `submitOnboarding` currently treats any existing `role` as evidence of a
  previous submission, which rejects a role-only profile before the first
  verification submission in the normal-user onboarding flow.
- Firestore rules prefer the role claim over the profile role. Admin claims must
  be provisioned through trusted Firebase Admin credentials, not browser code.

## Approaches

1. **Dedicated Firebase admin login with custom-claim authorization (selected).**
   Reuse Firebase email/password, but provide an isolated `/admin/login` page,
   route unauthenticated admin visits there, and continue to authorize the
   workspace with trusted custom claims. This fits the existing auth and
   authorization model without exposing general-account links.
2. **Reuse the shared sign-in page.** Rejected because it includes signup and
   password-reset links and does not provide the requested admin-only entry
   point.
3. **Introduce a separate admin identity provider.** Rejected because it
   duplicates Firebase identity and role management without a project
   requirement for a second provider.

## Behavior

- Admin role acceptance remains aligned with the existing admin gate:
  `admin`, `operations`, and `superadmin`.
- The dedicated page signs in with Firebase, refreshes/reads the user's trusted
  role claim, and only routes approved roles to `/admin`. Non-admins receive a
  clear access-denied outcome and do not see the admin shell.
- Signed-out visits to admin data routes redirect to `/admin/login`. The login
  route itself stays public to signed-out users.
- A role-only user profile permits an initial onboarding submission only when
  the requested role matches the existing role. A mismatched role remains
  denied. Profiles with prior verification/onboarding status or a submission
  timestamp continue through the existing correction-request-only resubmission
  flow. Admin accounts are not handled by this flow and must be routed directly
  to the admin workspace after successful admin authentication.
- Provisioning the specified UID changes only its role claim and profile role.
  Existing custom claims are preserved; profile, equipment, and related records
  are not deleted.

## Validation

- Add focused route/auth tests for signed-out admin redirection, allowed and
  denied admin roles, absence of signup/reset links, and protection from
  rendering the admin shell for non-admins.
- Add onboarding regressions proving a matching role-only profile can submit
  once, a role mismatch is denied, and a submitted profile without requested
  corrections remains blocked.
- Confirm target Firebase project and trusted credentials before changing the
  live UID claims/profile; verify the final claim and role without exposing
  credentials.

## Implementation calls

- Keep all admin role assignment in Firebase Admin SDK/trusted credentials.
- Do not add a callable endpoint that lets application users assign roles.
- Route a signed-in non-admin away from the admin shell rather than silently
  granting access based on a client-editable profile field.
- Treat the exact live cause of the onboarding report as unconfirmed until the
  affected account's profile state is known.

## Builder check decisions

- The configured Firebase project ID is `solarsharex`. Live role provisioning
  must explicitly target and verify that project.
- Read the target account's current claim/profile state using trusted
  credentials before mutation. Preserve unrelated custom claims and profile
  fields; if credentials or the target project cannot be verified, stop without
  writing.
- Route a signed-in non-admin to their own role workspace, or normal onboarding
  if they have no workspace role. Never render the admin shell for them.
