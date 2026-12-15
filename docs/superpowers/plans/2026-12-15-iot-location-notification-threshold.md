# IoT Location Notification Threshold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Suppress equipment-location notifications caused by GPS drift while retaining alerts for meaningful movement.

**Architecture:** Filter latitude/longitude from `getChangedTelemetryFields` unless both coordinate pairs are valid and their great-circle distance is at least 100 meters. Keep all other telemetry-change notification behavior and stored coordinate precision unchanged.

**Tech Stack:** Firebase Functions v2, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-iot-location-notification-threshold-design.md`

## Global Constraints

- Keep telemetry coordinates at full precision.
- Preserve notifications for status, power, ACC, and signal changes.
- Require valid previous and current coordinate pairs; do not alert on initial or invalid locations.
- Use a 100-meter threshold, inclusive.

## Review Focus

- Small coordinate jitter must not appear as a notification field; Task 1 tests this.
- Movement at or above 100 meters must still notify; Task 1 tests a meaningful move.
- Missing and out-of-range coordinates must not be interpreted as movement; Task 1 tests these cases.

---

### Task 1: Filter location jitter from telemetry notifications

**Files:**
- Modify: `functions/src/iot-telemetry.ts`
- Test: `functions/src/iot-telemetry.test.ts`

**Interfaces:**
- Consumes: `getChangedTelemetryFields(previous, current)` in `functions/src/iot-telemetry.ts`.
- Produces: The same ordered non-location field list, with `latitude` and `longitude` included only when valid coordinates move by at least 100 meters.

- [ ] **Step 1: Write failing tests**

Add tests named `ignores coordinate jitter below 100 meters`, `reports movement at or above 100 meters`, and `ignores initial or invalid coordinate pairs`. Confirm non-location fields still appear when changed.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- functions/src/iot-telemetry.test.ts`

Expected: FAIL because the current implementation reports every exact latitude/longitude change.

- [ ] **Step 3: Implement distance filtering**

Use a local Haversine calculation with Earth radius 6,371,000 meters. Require finite numeric latitudes within [-90, 90] and longitudes within [-180, 180]. Include both coordinate fields only when distance is at least 100 meters.

- [ ] **Step 4: Run focused and project verification**

Run:

`npm test -- functions/src/iot-telemetry.test.ts`
`npm test -- --exclude lib/firebase/firestore-rules.test.ts`
`npm run typecheck`
`npx prettier --check functions/src/iot-telemetry.ts functions/src/iot-telemetry.test.ts`
`npm --prefix functions run build`

Expected: all tests and checks pass.

- [ ] **Step 5: Commit**

```bash
git add functions/src/iot-telemetry.ts functions/src/iot-telemetry.test.ts docs/superpowers/specs/2026-12-15-iot-location-notification-threshold-design.md docs/superpowers/plans/2026-12-15-iot-location-notification-threshold.md
git commit -m "fix(iot): suppress GPS jitter notifications"
```
