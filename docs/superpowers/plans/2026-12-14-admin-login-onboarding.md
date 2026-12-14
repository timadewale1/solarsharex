# Admin Login and First Onboarding Submission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dedicated admin login, grant the requested UID admin access without deleting its data, and allow valid first-time normal-user onboarding from a role-only profile.

**Architecture:** Keep Firebase Email/Password and custom claims as the admin authentication boundary. Route signed-out admin visits to a separate login page and signed-in non-admins to their own workspace. Change `submitOnboarding` so role metadata alone is not treated as an earlier submission, while preserving role and verification protections.

**Tech Stack:** Next.js App Router, React, TypeScript, Firebase Auth, Firestore, Firebase Admin SDK, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-admin-login-onboarding-design.md`

## Global Constraints

- The existing admin roles remain `admin`, `operations`, and `superadmin`.
- The admin login has no signup or password-reset links.
- Normal users and admins use separate entry flows; admin accounts do not enter onboarding.
- A role-only profile permits a first onboarding submission only when the requested role matches the existing role.
- Profiles with prior verification/onboarding state continue to require admin-requested corrections before resubmission.
- The target Firebase project is `solarsharex`; live role changes require trusted credentials and project verification.
- Preserve unrelated custom claims, profile fields, workspace data, equipment, and all other records.

## Review Focus

- A matching role-only profile must complete its first submission; a different requested role must remain denied. Test in Task 1.
- A profile already pending verification must remain blocked without requested corrections. Test in Task 1.
- An unauthenticated `/admin` visit must go to `/admin/login`, not the shared signin page. Test in Task 2.
- A profile that says `admin` but lacks an allowed custom role claim must not render the admin shell. Test in Task 2.
- A missing credential or wrong Firebase project must stop the UID provisioning script before any write. Test via script dry-run/project guard in Task 4.

---

### Task 1: Allow first submission from a role-only normal-user profile

**Files:**

- Modify: `functions/src/index.ts` (`submitOnboarding`)
- Modify: `functions/src/index.test.ts`

**Interfaces:**

- `submitOnboarding` remains the existing Firebase callable with the same request and response shape.

- [ ] **Step 1: Write failing tests** for `submitOnboarding`:
  - Existing `{ role: "asset_owner" }` plus a matching onboarding request resolves to `{ status: "pending_review" }`.
  - Existing `{ role: "asset_owner" }` plus requested role `"operator"` rejects with `permission-denied`.
  - Existing `{ role: "asset_owner", verificationStatus: "pending" }` still rejects with `failed-precondition`.
- [ ] **Step 2: Run the focused tests and verify the role-only case fails for the current guard.**

Run: `npm --prefix functions test -- src/index.test.ts`

Expected: the matching role-only profile fails with the existing correction-only `failed-precondition`.

- [ ] **Step 3: Update the existing-profile guard** so role is not itself submission evidence, and check role mismatch independently before allowing or rejecting the first submission. Keep the existing correction-field checks unchanged.
- [ ] **Step 4: Re-run the focused tests and verify all onboarding cases pass.**

Run: `npm --prefix functions test -- src/index.test.ts`

Expected: all tests in `functions/src/index.test.ts` pass.

### Task 2: Route admin access separately from normal workspaces

**Files:**

- Modify: `components/workspace-guard.tsx`
- Modify: `components/workspace-guard.test.tsx`
- Create: `lib/firebase/workspace-path.ts`

**Interfaces:**

- `getWorkspacePath(role: string | undefined): string` maps standard user roles to their workspace and unknown roles to `/onboarding`.
- `getNonAdminWorkspacePath(role: string | undefined): string` maps only standard user roles; admin-like or unknown roles resolve to `/onboarding`.

- [ ] **Step 1: Add failing `WorkspaceGuard` tests** proving signed-out `/admin` routes to `/admin/login`, an allowed custom admin claim renders the protected content, a signed-in non-admin is sent to their own workspace, and a profile-only admin role without the claim cannot render the shell.
- [ ] **Step 2: Run `npx vitest run components/workspace-guard.test.tsx` and verify the new route/claim cases fail.**
- [ ] **Step 3: Add the workspace path helpers** in `lib/firebase/workspace-path.ts`; update the guard to leave `/admin/login` public, require an allowed token claim for every other `/admin` path, route unauthenticated users to `/admin/login`, and route non-admin users away from the admin shell.
- [ ] **Step 4: Re-run `npx vitest run components/workspace-guard.test.tsx` and verify all guard tests pass.**

### Task 3: Add the dedicated admin login page

**Files:**

- Create: `app/admin/login/page.tsx`
- Create: `app/admin/login/page.test.tsx`

**Interfaces:**

- The page signs in with Firebase Email/Password and accepts only custom claim roles `admin`, `operations`, or `superadmin`.
- Successful admin sign-in routes to `/admin`; other signed-in roles route to their own normal workspace or `/onboarding`.

- [ ] **Step 1: Write failing page tests** for successful admin-claim routing, denied non-admin routing, and the absence of signup/password-reset links.
- [ ] **Step 2: Run `npx vitest run app/admin/login/page.test.tsx` and verify the tests fail because the page does not exist.**
- [ ] **Step 3: Implement the dedicated form** using existing Firebase auth and pending-action patterns; force-refresh the ID token after sign-in before checking the claim. Do not include signup or password-reset links.
- [ ] **Step 4: Run `npx vitest run app/admin/login/page.test.tsx` and verify all page tests pass.**

### Task 4: Provision the specified UID in the verified Firebase project

**Files:**

- Create: `functions/scripts/provision-admin-role.mjs`
- Test: `functions/scripts/provision-admin-role.test.ts`

**Interfaces:**

- Fixed target UID: `YWJudb0jaTbA7D586QaUsfD9gBG2`.
- Fixed target project: `solarsharex`.
- Default invocation is read-only; `--apply` is required to mutate.

- [ ] **Step 1: Add a read-only dry-run** that uses Firebase Admin ADC, verifies the explicit project ID, reads only the target's role-related state, and reports what would change without printing tokens, PII, or full claims.
- [ ] **Step 2: Add a project/credential guard test** proving a wrong project or unavailable credentials exits before any mutation.
- [ ] **Step 3: Add the `--apply` path** to set only the target's custom claim `role: "admin"` (preserving other claims), profile `role`, and workspace preference `role`; leave all other records untouched. Report partial-write failures explicitly so a rerun is safe.
- [ ] **Step 4: Run the dry-run against `solarsharex`, inspect its minimal role-only output, then run `--apply` only if the expected UID/project are confirmed and trusted credentials are available.**
- [ ] **Step 5: Verify the auth claim, profile role, and workspace preference role are `admin`; verify no equipment or other records were deleted. If trusted credentials are unavailable, do not claim the live role change succeeded.**

### Task 5: Validate and commit the complete update

**Files:**

- Validate all files listed above and the design/plan documents.

- [ ] **Step 1: Run targeted app and Functions tests.**
- [ ] **Step 2: Run `npm test`, `npm run typecheck`, and `npm --prefix functions run build`.**
- [ ] **Step 3: Run Prettier check on all changed files and `git diff --check`.**
- [ ] **Step 4: Review the final diff and ensure unrelated untracked files remain untouched.**
- [ ] **Step 5: Commit only the admin/onboarding changes and their design/plan documents on `main`; do not push.**
