# BAANOO Poll Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Firebase logs prove whether each scheduled BAANOO task reaches Vercel and persists telemetry.

**Architecture:** Add structured Firebase logger events at task start, before and after each outbound batch request, and after processing the batch. Log counts, request correlation ID, response status, elapsed time, and safe error codes, without logging tokens, request payloads, or telemetry values.

**Tech Stack:** Firebase Functions v2, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-baanoo-poll-observability-design.md`

## Global Constraints

- Keep the existing 30-second task cadence, endpoint, and retry behavior unchanged.
- Log transport failures and rethrow them so Cloud Tasks retains its retry behavior.
- Do not log request payloads, tokens, or telemetry values.
- Preserve existing per-device failure logging.

## Review Focus

- A task with no connected equipment must report zero and skip the outbound request; Task 1 tests this.
- A transport failure must emit a safe structured failure log and remain retryable; Task 1 tests this.
- A successful batch must distinguish HTTP response from successfully persisted telemetry; Task 1 tests these counts and correlation fields.

---

### Task 1: Add stage-level BAANOO poll logs

**Files:**
- Modify: `functions/src/index.ts`
- Modify: `functions/src/index.test.ts`

**Interfaces:**
- Consumes: `scheduleBaanoolEquipmentPolls` and `pollConnectedBaanoolEquipment` as currently exported.
- Produces: `pollConnectedBaanoolEquipment` emits `BAANOO poll task started`, `BAANOO poll request started`, `BAANOO poll response received`, and `BAANOO poll batch completed` events; logs `BAANOO poll endpoint request failed` with a safe error code before rethrowing transport errors.

- [ ] **Step 1: Write failing tests**

Add tests named `logs the request and persistence stages for a successful poll batch`, `logs and rethrows outbound transport failures`, and `logs when no connected equipment is available`. Assert the successful flow logs task start with `connectedEquipmentCount`, request start with `batchNumber` and `batchSize`, response receipt with `statusCode`, `requestId`, `resultCount`, and `durationMs`, and batch completion with `persistedCount` and `failedCount`. For a request error with `code: "ECONNRESET"`, assert the failure event contains the safe code and the same error is rethrown. For no equipment, assert `connectedEquipmentCount: 0`, the existing no-equipment event, and no outbound request.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- functions/src/index.test.ts`

Expected: FAIL because the worker does not yet emit success-stage logs or structured transport-failure details.

- [ ] **Step 3: Implement structured logs**

Use the existing Firebase logger. Emit the exact event names tested above. Include elapsed milliseconds and only a bounded/safe transport error code. Do not alter request contents, endpoint, scheduling, persistence semantics, or retry decisions.

- [ ] **Step 4: Run focused and project verification**

Run:

`npm test -- functions/src/index.test.ts`
`npm run typecheck`
`npx prettier --check functions/src/index.ts functions/src/index.test.ts`
`npm --prefix functions run build`

Expected: all tests and checks pass.

- [ ] **Step 5: Commit**

```bash
git add functions/src/index.ts functions/src/index.test.ts
git commit -m "chore(iot): log BAANOO polling stages" -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
