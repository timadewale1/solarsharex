# Role-Specific Notifications Design

## Intent

Make notifications easy to find and enable from the dashboards. The owner, operator, and booking-agent workspaces will each have their own notification page and navigation, while reusing the existing notification data and inbox UI. Admin already has a separate notifications page.

## Goals

- Add a Notifications sidebar link for owner, operator, and booking-agent workspaces.
- Show a bell and unread count in each workspace header, including the admin header.
- Render each role's inbox inside that role's workspace shell.
- Prevent authenticated users from rendering another role's dashboard shell, using the existing root `WorkspaceGuard`.
- Add the existing browser push opt-in control to each role's Settings page.
- Clear the visible unread count when the Firestore listener reports an error, while retaining an accessible unavailable status.
- Keep existing in-app records, push delivery, notification preferences, and telemetry behavior intact.
- Preserve `/notifications` as a compatibility route for existing links and authenticated users without one of the workspace roles.

## Non-goals

- Change notification copy, recipients, or IoT event generation.
- Change the existing notification preference or add a new per-account push preference.
- Add a new farmer workspace or alter admin notification management.

## Approaches

1. **Central role enforcement in `WorkspaceGuard` (selected).** Resolve the Firebase custom claim first and fall back to `users/{uid}.role` only when the claim is missing. Require `asset_owner`, `operator`, or `booking_agent` for the matching dashboard route group and redirect a mismatched user to their own workspace (or `/onboarding` if no supported workspace role exists). Keep the existing admin role gate. This protects all dashboard pages without duplicating checks in individual pages or shells.
2. **Check the role inside each shell or page.** This can show a shell-specific denial, but duplicates access logic and risks missed routes.
3. **Enforce access in middleware.** This would require server-readable Firebase Auth/session credentials that the current client-auth application does not have.

## Constraints and calls

- The owner, operator, and booking-agent settings pages will expose browser permission and FCM token registration through the existing `NotificationPermission` component.
- Push tokens are per browser/device. Push delivery cannot be tested for an account until that account enables push on a browser and registers a token.
- The unread bell must subscribe after Firebase Auth restoration so it works when auth is not immediately available at mount time.
- If the unread listener errors after returning a count, clear the numeric badge and report that the count is unavailable rather than showing stale data.
- The role claim is authoritative when present; the user profile is only a fallback when the claim is absent. Dashboard role mismatches redirect to the account's own workspace; unknown or farmer roles go to `/onboarding`.
- Admin already has a Notifications sidebar entry and page; the bell is the only requested admin-shell navigation change.
- Farmer accounts have no dashboard sidebar; the legacy route remains their inbox fallback.
