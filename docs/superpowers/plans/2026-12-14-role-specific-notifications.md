# Role-Specific Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give owner, operator, and booking-agent users separate inbox pages, visible navigation, unread-count bells, and a push opt-in in Settings.

**Architecture:** Keep `NotificationCenter` as the shared inbox renderer and add thin pages inside each workspace shell. A role resolver sends legacy `/notifications` links to the correct page while leaving a standalone inbox fallback for accounts without a workspace shell. Each shell mounts the same auth-aware bell with a role-specific destination; the shared workspace settings form exposes the existing push opt-in component.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Firebase Auth/Firestore/Messaging, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-role-specific-notifications-design.md`

## Global Constraints

- Add `/owner/notifications`, `/operator/notifications`, and `/booking/notifications`.
- Keep `/notifications` as a compatibility route and `/admin/notifications` as the admin inbox.
- Reuse existing notification records, delivery, preferences, and telemetry behavior; do not add a push preference or migrate data.
- Browser push tokens remain device-specific and require browser permission plus FCM token registration.
- The unread bell must subscribe after Firebase Auth restoration.

## Review Focus

- Delayed Auth restoration: the unread listener must attach when a user arrives after initial render. Test callback-driven subscription in `components/notification-dock.test.tsx`.
- Empty and non-empty unread results: show no badge at zero and the exact unread count otherwise. Test both in `components/notification-dock.test.tsx`.
- Missing role claim: legacy routing must use the profile role. Test in `components/legacy-notifications-route.test.tsx`.
- Farmer or unknown role: keep an authenticated standalone inbox instead of routing to an unrelated shell. Test in `components/legacy-notifications-route.test.tsx`.
- Push permission denied or VAPID missing: Settings must show the opt-in status and avoid registering a token. Test through `components/workspace-settings-form.test.tsx`.
- User-scoped inbox: notifications must remain filtered by the authenticated UID and unread state. Test the Firestore query arguments in `components/notification-dock.test.tsx`.

---

### Task 1: Create role-specific inbox routes and legacy routing

**Files:**

- Create: `lib/notifications.ts`
- Create: `components/legacy-notifications-route.tsx`
- Test: `app/notifications/page.test.tsx`
- Create: `app/owner/notifications/page.tsx`
- Create: `app/operator/notifications/page.tsx`
- Create: `app/booking/notifications/page.tsx`
- Modify: `app/notifications/page.tsx`

**Interfaces:**

- Produces `getRoleNotificationsPath(role: unknown): string | null`; maps `asset_owner` to `/owner/notifications`, `operator` to `/operator/notifications`, `booking_agent` to `/booking/notifications`, and `admin`, `operations`, and `superadmin` to `/admin/notifications`; unknown roles return `null`.
- Each role page uses its matching shell and the existing `NotificationCenter`.
- The legacy route waits for Auth, resolves role from token claims with the user profile as fallback, redirects known workspace roles, and renders a standalone inbox for roles without a workspace shell.

- [x] **Step 1: Write a legacy-route integration test** asserting role redirects, profile-role fallback, and standalone inbox for a farmer.
- [x] **Step 2: Run `npx vitest run app/notifications/page.test.tsx` and verify the existing route fails to redirect workspace roles.**
- [x] **Step 3: Implement `getRoleNotificationsPath`, the legacy route component, and the three shell-wrapped pages.**
- [x] **Step 4: Run `npx vitest run app/notifications/page.test.tsx` and verify all redirects and the standalone fallback pass.**

### Task 2: Add sidebar links and visible header bells

**Files:**

- Modify: `components/notification-dock.tsx`
- Test: `components/notification-dock.test.tsx`
- Modify: `components/owner-shell.tsx`
- Modify: `components/operator-shell.tsx`
- Modify: `components/booking-shell.tsx`
- Modify: `components/app-shell.tsx`
- Test: `components/workspace-notification-navigation.test.tsx`

**Interfaces:**

- `NotificationDock` accepts a required `href: string` prop; owner, operator, booking-agent, and admin shells pass their respective notification paths.
- The dock uses `onAuthStateChanged`, queries `notifications` by `userId == uid` and `read == false`, renders a Lucide bell, and exposes the unread count accessibly.
- Sidebar links use the role-specific routes from Task 1.

- [x] **Step 1: Write dock tests** for delayed Auth, UID-scoped unread query, zero/non-zero count, accessible label, and the supplied destination.
- [x] **Step 2: Run `npx vitest run components/notification-dock.test.tsx` and verify delayed-auth subscription and role destination fail against the current dock.**
- [x] **Step 3: Implement the auth-aware, destination-configurable bell in `components/notification-dock.tsx`.**
- [x] **Step 4: Run `npx vitest run components/notification-dock.test.tsx` and verify the tests pass.**
- [x] **Step 5: Write shell navigation tests** asserting each role sidebar exposes its notification path and each workspace header renders a bell link.
- [x] **Step 6: Run `npx vitest run components/workspace-notification-navigation.test.tsx` and verify the expected failures.**
- [x] **Step 7: Add the links and mount the bell in all four workspace headers.**
- [x] **Step 8: Run `npx vitest run components/workspace-notification-navigation.test.tsx` and verify all shell assertions pass.**

### Task 3: Expose push opt-in in workspace Settings

**Files:**

- Modify: `components/workspace-settings-form.tsx`
- Test: `components/workspace-settings-form.test.tsx`
- Modify: `app/notifications/page.tsx` only if needed to keep the standalone fallback's existing push control.

- [x] **Step 1: Write settings integration tests** asserting the push opt-in appears for owner, operator, and booking-agent settings, existing controls remain unchanged, and permission-denied, missing-VAPID, and successful-token paths behave explicitly.
- [x] **Step 2: Run `npx vitest run components/workspace-settings-form.test.tsx` and verify the new push-control assertion fails.**
- [x] **Step 3: Render the existing `NotificationPermission` component from `WorkspaceSettingsForm`.**
- [x] **Step 4: Run `npx vitest run components/workspace-settings-form.test.tsx` and verify it passes.**

### Task 4: Verify the integrated notification experience

**Files:**

- No additional files unless an integration failure requires a focused correction.

- [x] **Step 1: Run `npx vitest run app/notifications/page.test.tsx components/notification-dock.test.tsx components/workspace-notification-navigation.test.tsx components/workspace-settings-form.test.tsx`.**
- [x] **Step 2: Run `npm test` and verify the complete suite passes.**
- [x] **Step 3: Run `npm run typecheck`, `npm --prefix functions run build`, and `npm run build`; verify all succeed.**
- [x] **Step 4: Run `npx prettier --check` on new files and compact changed files, manually review formatting in the four existing shell files without reformatting unrelated code, and run `git diff --check`.**
- [x] **Step 5: Review the final diff to ensure only notification navigation, inbox routing, push opt-in, tests, and their design/plan documents changed.**
