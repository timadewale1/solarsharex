# Server-Side IoT Polling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep BAANOO equipment telemetry and power-transition logs updating while no owner is signed in, targeting one poll every 30 seconds.

**Architecture:** A Firebase `onSchedule` launcher runs once per minute and enqueues two Cloud Tasks for the current minute, 30 seconds apart. A single-concurrency task handler loads connected equipment, uses Google OIDC to call the existing BAANOO route in one batch, and persists readings through the same transaction logic used by manual refresh. Remove the owner-shell polling loop after the server path is ready.

**Tech Stack:** Firebase Functions v2 Scheduler and Tasks, Firebase Admin SDK, Google Auth Library, Next.js Route Handler, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-server-side-iot-polling-design.md`

## Global Constraints

- Use one scheduler job per minute and dispatch two tasks 30 seconds apart.
- Keep Cloud Tasks concurrency at one to avoid concurrent access to the shared BAANOO session.
- Authenticate the server poll action with a Google-signed ID token whose audience is the BAANOO route and whose email is the SolarShareX Functions runtime service account.
- Keep current owner-authenticated manual refresh behavior.
- Do not display polling failures in the UI; log only safe request identifiers and error categories.
- Do not create a worktree or stage unrelated workspace files.
- The approach avoids an always-on worker; Cloud Tasks and Functions are expected to remain within their no-cost operation/invocation quotas at two dispatches per minute, but compute, Firestore, and Vercel charges depend on device count and actual runtime.

## Review Focus

- The updated wordmark currently exists at the repository root, while `BrandLogo` serves the older file from `public/`: copy the updated asset into the served path and verify the favicon remains the existing matching icon.
- Duplicate scheduler delivery for the same minute: enqueue no duplicate task pair.
- Incorrect or expired Google identity token: reject the server-only polling action while preserving Firebase user authentication.
- A BAANOO failure for one device: record a safe per-device failure and continue the batch.
- Repeated identical telemetry: do not create duplicate work logs; only power-state transitions open or close logs.
- Empty or disconnected equipment set: do not call the BAANOO route or write telemetry.

---

### Task 0: Publish the Updated Brand Asset

**Files:**

- Modify: `public/solarsharex_logo.png` using the already-committed root asset `solarsharex_logo.png`
- Test: `components/brand-logo.test.tsx`

**Interfaces:**

- Consumes: `BrandLogo` serves `/solarsharex_logo.png` from the `public` directory.
- Preserves: the matching favicon asset at `public/solarsharex_favlogo.png` and `app/icon.png`.

- [ ] **Step 1: Verify the current root and public wordmarks differ**

Compare SHA-256 hashes for `solarsharex_logo.png` and `public/solarsharex_logo.png`; confirm the root asset is the updated wordmark and the `public` asset is the stale one.

- [ ] **Step 2: Replace the served public wordmark with the updated root asset**

Copy the root `solarsharex_logo.png` bytes to `public/solarsharex_logo.png`; do not change the favicon or unrelated branding.

- [ ] **Step 3: Verify the app serves the updated bytes and run the logo test**

Confirm both wordmark hashes now match and run `npx vitest run components/brand-logo.test.tsx`.
Expected: hashes match and the logo component test passes.

### Task 1: Secure the BAANOO Batch Poll Route

**Files:**

- Modify: `app/api/iot/baanool/route.ts`
- Test: `app/api/iot/baanool/route.test.ts`
- Modify: root `package.json` and `package-lock.json` to add `google-auth-library`
- Modify: `.env.example` to document `BAANOO_POLL_SERVICE_ACCOUNT_EMAIL`

**Interfaces:**

- Produces: a server-only `action: "poll"` request accepting equipment IDs and device names, and a response containing per-equipment telemetry or a safe error code.
- Consumes: the existing serialized BAANOO browser session and Firebase-authenticated `login`, `connect`, and `refresh` actions. Server polling uses `x-baanool-poll: 1` to choose OIDC verification before reading the body; the Google token itself grants access.

- [ ] **Step 1: Write failing route tests**

Add tests that accept a valid Google ID token from the configured Functions service account for the exact route audience, reject a token with the wrong audience or service-account email, preserve Firebase-token authorization for user actions, return one failed device result without discarding other successful results, and reject batches larger than five devices.

- [ ] **Step 2: Run the focused route tests and verify they fail for the missing server-only action/auth**

Run: `npx vitest run app/api/iot/baanool/route.test.ts`
Expected: new service-auth and batch tests fail while existing route tests pass.

- [ ] **Step 3: Implement Google OIDC verification and bounded batch polling**

Verify the ID token audience and exact Functions service-account email. Permit the batch `poll` action only through that identity, process devices sequentially through the existing page lock, and return per-device outcomes without exposing portal details.
Document the required allowlisted service-account email in `.env.example`; configure the same value in Vercel before deployment.

- [ ] **Step 4: Run the focused route tests**

Run: `npx vitest run app/api/iot/baanool/route.test.ts`
Expected: all route tests pass.

### Task 2: Reuse the Existing Telemetry and Work-Log Transaction

**Files:**

- Modify: `functions/src/index.ts`
- Create: `functions/src/iot-telemetry-persistence.ts`
- Test: `functions/src/index.test.ts`

**Interfaces:**

- Produces: a shared server helper `persistBaanoolEquipmentTelemetry(db, equipmentId, expectedOwnerId, telemetry): Promise<boolean>` used by both the authenticated callable and the scheduled poller.
- Consumes: the existing equipment telemetry normalization, Firestore transaction, and work-log transition helpers.

- [ ] **Step 1: Write a failing test for server polling persistence**

Assert a connected equipment record can be updated without user auth, `off -> on` creates exactly one open work log, `on -> off` closes it, and an unchanged/retried reading does not create another log.

- [ ] **Step 2: Run the focused function test and verify it fails**

Run: `npx vitest run functions/src/index.test.ts -t "server telemetry polling"`
Expected: FAIL because the shared server persistence helper is missing.

- [ ] **Step 3: Extract and reuse the transaction helper**

Keep the callable's owner check, make the expected owner explicit for server calls, and preserve the current power-state transition and log fields.

- [ ] **Step 4: Run the focused function test**

Run: `npx vitest run functions/src/index.test.ts -t "server telemetry polling"`
Expected: PASS for transitions and duplicate-delivery behavior.

### Task 3: Add the Scheduled Launcher and Cloud Task Worker

**Files:**

- Modify: `functions/src/index.ts`
- Test: `functions/src/index.test.ts`
- Modify: `functions/package.json` and `functions/package-lock.json` to add `google-auth-library` directly

**Interfaces:**

- Produces: `scheduleBaanoolEquipmentPolls` (one-minute Firebase scheduler) and `pollConnectedBaanoolEquipment` (single-concurrency task queue function).
- Consumes: Task 1's batch route contract and Task 2's `persistBaanoolEquipmentTelemetry` helper.

- [ ] **Step 1: Write failing scheduler and task-handler tests**

Assert each scheduler minute creates task dispatch times at `now` and `now + 30_000`, duplicate delivery for the same minute creates no second pair, and the worker skips disconnected equipment while processing each connected device independently.

- [ ] **Step 2: Run focused function tests and verify they fail**

Run: `npx vitest run functions/src/index.test.ts -t "BAANOO poll scheduling"`
Expected: FAIL because the scheduler and task worker are missing.

- [ ] **Step 3: Implement the scheduler and worker**

Use a Firestore minute marker for scheduler idempotency, one Cloud Tasks queue with `maxConcurrentDispatches: 1`, task dispatch times 30 seconds apart, and GoogleAuth ID tokens with the BAANOO route URL as audience. Log safe request IDs/error codes for individual failures and continue the batch.

- [ ] **Step 4: Run focused function tests and build**

Run: `npx vitest run functions/src/index.test.ts -t "BAANOO poll scheduling"`
Expected: PASS.

Run: `npm --prefix functions run build`
Expected: TypeScript build passes.

### Task 4: Remove Duplicate Browser Polling

**Files:**

- Modify: `components/owner-shell.tsx`
- Test: `components/owner-shell.test.tsx`
- Delete: `components/iot-owner-poll.tsx`, `components/iot-owner-poll.test.tsx`
- Delete: `lib/iot/poll-scheduler.ts`, `lib/iot/poll-scheduler.test.ts`

**Interfaces:**

- Consumes: the server-side polling worker from Task 3.
- Preserves: explicit manual refresh in `app/owner/equipment/[equipmentId]/page.tsx`.

- [ ] **Step 1: Write a failing owner-shell test, then remove the polling mount and client-only scheduler**

Assert that mounting `OwnerShell` does not mount the automatic poller. Run it before removing the poller and confirm it fails. Then keep the manual refresh button and its Firebase-authenticated callable path unchanged while removing the owner-shell poller and its client-only scheduler.

- [ ] **Step 2: Run the focused UI tests**

Run: `npx vitest run app/owner/equipment/[equipmentId]/page.test.tsx components/workspace-notification-navigation.test.tsx`
Expected: manual refresh and owner navigation continue to pass without background browser polling.

### Task 5: Validate and Deploy

**Files:**

- Deploy: Firebase Functions scheduler and task worker; deploy the Next.js route update to Vercel before enabling scheduled polling.

- [ ] **Step 1: Run the full repository tests, typecheck, and formatting checks**

Run: `npm test`
Expected: all tests pass.

Run: `npm run typecheck` and `npm --prefix functions run build`
Expected: both exit with code 0.

Run: `npx prettier --check` on the changed TypeScript, JSON, and design files.
Expected: formatting passes.

- [ ] **Step 2: Deploy the BAANOO route update to Vercel and the scheduler/task functions to Firebase project `solarsharex`**

Set `BAANOO_POLL_SERVICE_ACCOUNT_EMAIL` in Vercel to the verified Functions runtime identity, then deploy only the app route and the two new Firebase functions. Do not deploy unrelated Hosting, Storage, or Firestore resources.

- [ ] **Step 3: Verify the Cloud Scheduler job, Cloud Tasks queue, and function logs**

Expected: the launcher runs once per minute, enqueues two polls spaced 30 seconds apart, and successful power transitions create/close work logs without a signed-in owner.

- [ ] **Step 4: Commit only the polling feature files**

Use the repository's Conventional Commit format and the required Copilot co-author trailer.
