# SolarShareX Key Action Feedback Design

## Intent

Make the controls users depend on to complete important tasks visibly respond while the real operation is underway, preventing uncertainty and duplicate actions.

## Goals

- Prioritize account access, onboarding/profile saves, equipment changes, bookings/orders, job/request workflows, wallet operations, messaging/notifications, and important administrative updates.
- During real pending work, show a clear pending label and accessible busy state, prevent duplicate activation, and restore the control when the operation completes.
- Keep instantaneous navigation and local controls responsive; show selected or completed state where useful instead of implying asynchronous work.

## Non-goals

- Showing artificial progress for instantaneous actions.
- Reworking business logic or authorization.
- Adding a global click interceptor that cannot track when an operation completes.
- Adding loading behavior to placeholder buttons that do not yet perform a real action.

## Approaches

1. **Shared, explicitly wired feedback patterns (selected).** A reusable async action button and form pending context observe real promises and provide consistent feedback without hiding errors.
2. **Global click interception.** This cannot distinguish navigation, local interactions, and long-running work, and risks false progress or swallowed errors.
3. **Per-page bespoke pending UI.** This tracks promises but duplicates implementation and yields inconsistent labels and accessibility.

## Design and constraints

- Provide a `PendingActionButton` for important non-form operations and `PendingForm`/`PendingSubmitButton` for async form submissions.
- Pending actions display a contextual label and spinner, set `aria-busy`, disable repeated activation, and restore the control after either success or failure.
- Tie pending feedback to the actual returned promise. Preserve existing error reporting and do not swallow errors.
- Keep immediate local controls and route navigation immediate. Existing selected-state feedback remains intact.
- Prefer existing styles, dependencies, and test conventions. Do not stage or commit unrelated worktree changes.

## Verification

- Add focused tests for duplicate activation, accessible pending output, and reset after success or rejection.
- Cover the prioritized existing action flows and run focused tests plus project type-check/lint/build checks as supported by existing scripts.
