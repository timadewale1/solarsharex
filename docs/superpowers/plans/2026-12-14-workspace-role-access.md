# Workspace Role Access Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Keep signed-in users out of dashboard shells for roles other than their own and prevent stale unread badges after listener failures.

**Architecture:** Extend the root `WorkspaceGuard` to check the required role for `/owner`, `/operator`, and `/booking` paths. Resolve roles from Firebase custom claims, falling back to the Firestore user profile only when no string claim exists; redirect mismatches to the user's workspace or `/onboarding`. Reuse the resolver in legacy notification routing and clear unread counts when their Firestore listener errors.

**Tech Stack:** Next.js App Router, React, Firebase Auth/Firestore, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-role-specific-notifications-design.md`

## Global Constraints

- The role claim is authoritative when present; the user profile is only a fallback when the claim is absent.
- Dashboard role mismatches redirect to the account's own workspace; unknown or farmer roles go to `/onboarding`.
- Admin access remains enforced by `AdminWorkspaceGate`.
- If the unread listener errors after returning a count, clear the numeric badge and report that the count is unavailable rather than showing stale data.

## Review Focus

- Switching from an allowed path to a different role's path must not render the new shell even for one frame.
- Auth changes during an asynchronous role lookup must invalidate stale results and hide the previous user's shell.
- Legacy notification redirects must ignore role lookups that finish after sign-out or route unmount.
- A missing profile document, malformed role, or role lookup error must fail closed without rendering protected children.
- An existing custom role claim must take precedence over a conflicting profile value.
- Admin routes, onboarding, and the legacy standalone `/notifications` route must preserve their current access behavior.
- A Firestore unread-listener error after a prior successful snapshot must clear the old visible count.

---

### Task 1: Enforce workspace role boundaries

**Files:**

- Create: `lib/firebase/user-role.ts`
- Modify: `components/workspace-guard.tsx`
- Test: `components/workspace-guard.test.tsx`
- Modify: `components/legacy-notifications-route.tsx`
- Test: `app/notifications/page.test.tsx`

**Interfaces:**

- `getFirebaseUserRole(user: Pick<User, "uid" | "getIdTokenResult">): Promise<string | undefined>` returns a string custom claim when present; otherwise it returns a string profile role only when `users/{uid}` exists.
- `WorkspaceGuard` requires `asset_owner` for `/owner/**`, `operator` for `/operator/**`, and `booking_agent` for `/booking/**`; mismatches replace-navigate to `/owner`, `/operator`, `/booking`, `/admin`, or `/onboarding` according to the resolved role.
- `/admin/**`, `/onboarding`, and `/notifications` keep their existing access rules.

- [x] Add failing guard and legacy-route integration tests for cross-role redirects, claim precedence, profile fallback, lookup errors, role-path changes, sign-out races, account switches, and stale redirects after unmount.
- [x] Run `npx vitest run components/workspace-guard.test.tsx app/notifications/page.test.tsx` and verify the cross-role cases fail before implementation.
- [x] Implement the shared role resolver, use it from the legacy route, and extend `WorkspaceGuard`; bind access state to the current path so children do not render while a role check is pending.
- [x] Run `npx vitest run components/workspace-guard.test.tsx app/notifications/page.test.tsx` and verify all role-routing and stale-redirect cases pass.

### Task 2: Clear stale unread counts on listener errors

**Files:**

- Modify: `components/notification-dock.tsx`
- Test: `components/notification-dock.test.tsx`

**Interfaces:**

- An unread listener error clears the displayed count and sets the accessible label to `Notifications, unread count unavailable`.

- [x] Add a test that emits an unread count, then an error, and asserts the badge disappears while the unavailable label is exposed.
- [x] Run `npx vitest run components/notification-dock.test.tsx` and verify the new error-state assertion fails before implementation.
- [x] Clear the count from the listener error handler.
- [x] Run `npx vitest run components/notification-dock.test.tsx` and verify exact counts and error-state behavior pass.

### Task 3: Verify the complete access-control change

- [x] Run `npm test -- --maxWorkers=2 --minWorkers=1` and verify the full suite passes; limit workers because unrestricted Vitest exceeded the available memory.
- [x] Run `npm run typecheck`, `npm --prefix functions run build`, and `npm run build`; verify all succeed.
- [x] Run focused Prettier checks and `git diff --check`.
- [x] Review the scoped diff and confirm unrelated working-tree files remain untouched.
