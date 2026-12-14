# SolarShareX Key Action Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the most important user actions clear, accessible, duplicate-safe feedback while their real asynchronous operation is running.

**Architecture:** Add reusable pending action and form controls that observe returned promises, then wire them into existing high-priority actions without changing business logic or fabricating progress for immediate controls.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Lucide icons, existing Vitest/jsdom tests.

**Spec:** `docs/superpowers/specs/2026-12-14-key-action-feedback-design.md`

## Global Constraints

- Prioritize account access, onboarding/profile saves, equipment changes, bookings/orders, job/request workflows, wallet operations, messaging/notifications, and important administrative updates.
- During real pending work, show a clear pending label and accessible busy state, prevent duplicate activation, and restore the control when the operation completes.
- Keep instantaneous navigation and local controls responsive; show selected or completed state where useful instead of implying asynchronous work.
- Tie pending feedback to the actual returned promise. Preserve existing error reporting and do not swallow errors.
- Keep immediate local controls and route navigation immediate. Existing selected-state feedback remains intact.
- Prefer existing styles, dependencies, and test conventions. Do not stage or commit unrelated worktree changes.

## Review Focus

- Rapid repeated clicks before React renders: the underlying async action must run once.
- A rejected action: pending UI must clear and existing error reporting must remain visible.
- A synchronous action: it must not show a false pending state.
- A pending form with multiple submit controls: only that form's controls must be disabled and show the correct label.
- Existing handlers that start async work: they must return the promise so the wrapper tracks its actual completion.

---

### Task 1: Create tested pending action and form controls

**Files:**
- Create: `components/pending-actions.tsx`
- Test: `components/pending-actions.test.tsx`

**Interfaces:**
- Produces: `PendingActionButton({ onClick, pendingLabel, children, ...buttonProps })`, where `onClick` returns `void | Promise<unknown>`.
- Produces: `PendingForm({ onSubmit, children, ...formProps })`, where `onSubmit` returns `void | Promise<unknown>`.
- Produces: `PendingSubmitButton({ pendingLabel, children, ...buttonProps })`, which reads pending state only from its nearest `PendingForm`.

- [x] **Step 1: Write failing tests** for async button pending text/`aria-busy`/disabled state, suppression of a second click, reset after resolve and reject, synchronous no-op behavior, and form-local submit state.
- [x] **Step 2: Run `npx vitest run components/pending-actions.test.tsx`;** expect failure because the components do not exist.
- [x] **Step 3: Implement the three components** with a ref-based in-flight guard, promise-based pending state, a form-scoped context, an accessible spinner, and `finally` cleanup without catching or hiding action errors.
- [x] **Step 4: Run `npx vitest run components/pending-actions.test.tsx`;** expect all focused tests to pass.

### Task 2: Wire account, profile, settings, and equipment actions

**Files:**
- Modify: `app/auth/signin/page.tsx`
- Modify: `app/auth/signup/page.tsx`
- Modify: `app/auth/reset-password/page.tsx`
- Modify: `app/auth/verify-email/page.tsx`
- Modify: `app/onboarding/page.tsx`
- Modify: `app/invite/[token]/page.tsx`
- Modify: `components/workspace-profile-form.tsx`
- Modify: `components/workspace-settings-form.tsx`
- Modify: `components/logout-button.tsx`
- Modify: `components/app-shell.tsx`
- Modify: `app/owner/equipment/new/page.tsx` (preserve its existing real save/IoT pending state)
- Test: `app/auth/signin/page.test.tsx`
- Test: existing auth, onboarding, settings, and equipment page tests

**Interfaces:**
- Consumes: `PendingForm`, `PendingSubmitButton`, and `PendingActionButton` from Task 1.

- [x] **Step 1: Add a failing sign-in integration test** using a deferred Firebase promise; assert the submit button shows its pending label, is `aria-busy`, and cannot be submitted twice.
- [x] **Step 2: Run `npx vitest run app/auth/signin/page.test.tsx`;** expect the new pending-state assertion to fail.
- [x] **Step 3: Wire actual account/profile/settings/logout and invite actions** to the shared controls. Return existing promises from handlers, choose contextual labels, and preserve the existing validation, error messages, redirect, and equipment-save behavior.
- [x] **Step 4: Run the focused account/settings/equipment tests** with `npx vitest run app/auth app/onboarding components/workspace-settings-form.test.tsx app/owner/equipment/new/page.test.tsx`; expect all to pass.

### Task 3: Wire equipment, request, job, and agreement actions

**Files:**
- Modify: `app/owner/equipment/[equipmentId]/page.tsx`
- Modify: `app/owner/requests/page.tsx`
- Modify: `app/owner/requests/[requestId]/page.tsx`
- Modify: `app/owner/requests/[requestId]/assign/page.tsx`
- Modify: `app/owner/jobs/page.tsx`
- Modify: `app/owner/jobs/confirm/page.tsx`
- Modify: `app/owner/agreements/page.tsx`
- Modify: `app/operator/jobs/[requestId]/page.tsx`
- Modify: `app/operator/invitations/page.tsx`
- Modify: `app/operator/agreements/page.tsx`
- Modify: `app/admin/verification/[userId]/page.tsx`
- Modify: `app/admin/agreements/page.tsx`
- Modify: `app/admin/agreements/[agreementId]/page.tsx`
- Test: `app/operator/jobs/[requestId]/page.test.tsx`

**Interfaces:**
- Consumes: Task 1 pending action/form controls.

- [x] **Step 1: Add a focused operator-job page test** asserting a status mutation shows its pending label and blocks duplicate requests.
- [x] **Step 2: Run `npx vitest run app/operator/jobs/[requestId]/page.test.tsx`;** expect the pending assertion to fail before wiring.
- [x] **Step 3: Wire real claim/assignment, status/completion, invitation response, verification, agreement sign/download, and equipment update operations** to promise-aware controls. Keep map/log/modal toggles immediate.
- [x] **Step 4: Run the focused tests for the changed pages** with `npx vitest run app/owner app/operator app/admin/verification`; expect all to pass.

### Task 4: Wire booking, wallet, messaging, and notification actions

**Files:**
- Modify: `app/booking/farmers/new/page.tsx`
- Modify: `app/booking/requests/new/page.tsx`
- Modify: `app/booking/requests/[requestId]/page.tsx`
- Modify: `app/booking/requests/[requestId]/edit/page.tsx`
- Modify: `app/booking/orders/page.tsx`
- Modify: `app/booking/orders/[orderId]/page.tsx`
- Modify: `app/booking/orders/[orderId]/edit/page.tsx`
- Modify: `app/booking/payments/[paymentId]/page.tsx`
- Modify: `app/admin/messages/page.tsx`
- Modify: `components/wallet-dashboard.tsx`
- Modify: `components/request-message-thread.tsx`
- Test: `components/request-message-thread.test.tsx`
- Modify: `components/operator-invitation-message-thread.tsx`
- Modify: `components/notification-permission.tsx`
- Modify: `components/notification-center.tsx`
- Test: `components/wallet-dashboard.test.tsx`

**Interfaces:**
- Consumes: Task 1 pending action/form controls.

- [x] **Step 1: Add focused integration assertions** to `components/wallet-dashboard.test.tsx` and `components/request-message-thread.test.tsx`, verifying contextual pending labels and disabled submit controls during deferred promises.
- [x] **Step 2: Run `npx vitest run components/wallet-dashboard.test.tsx components/request-message-thread.test.tsx`;** expect the new assertions to fail before wiring.
- [x] **Step 3: Wire real farmer/request/order/payment/wallet/message/notification operations** to shared pending controls. Preserve validation and result/error messages; leave row selection, grouping selection, and other immediate state changes responsive.
- [x] **Step 4: Run changed booking, wallet, message, and notification tests** with `npx vitest run app/booking components/wallet-dashboard.test.tsx components/notification-dock.test.tsx`.

### Task 5: Validate prioritized action coverage

**Files:**
- Verify: all files listed in Tasks 2–4
- Test: existing targeted tests and shared pending-control tests

- [x] **Step 1: Review the changed primary-action inventory** and confirm every wrapped handler returns its real promise and every busy label describes its operation.
- [x] **Step 2: Run the combined focused test set** with `npx vitest run components/pending-actions.test.tsx app/auth app/onboarding app/owner app/operator app/booking app/admin/verification components/workspace-settings-form.test.tsx components/wallet-dashboard.test.tsx components/notification-dock.test.tsx`.
- [x] **Step 3: Run `npm run typecheck` and the repository's focused lint command**; fix only issues introduced by these changes.
