# Baanoo Device Status and Battery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Display Baanoo device status and battery on owner equipment details and refresh IoT telemetry every 30 seconds.

**Architecture:** Extend the existing Baanoo parser and Firebase telemetry payload with a display status label and optional validated battery percentage. Keep the existing normalized device status and equipment power state separate; use a small tested UI component for the owner page readings.

**Tech Stack:** Next.js, React, TypeScript, Firebase Functions/Firestore, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-baanoo-device-status-battery-design.md`

## Global Constraints

- Show `online` in the app when Baanoo reports `still`.
- Preserve Baanoo's offline duration label, such as `offline (20hours+)`.
- Store battery percentage only when it is a finite number from 0 through 100.
- Omit a missing or invalid battery field from persisted telemetry so the UI can show `Not reported`.
- Keep IoT device status distinct from equipment power (`on` / `off`).
- Poll every 30 seconds, retain the immediate first poll, and do not overlap an in-flight poll.
- Keep missing or invalid battery readings out of the display as a reported percentage.

## Review Focus

- Baanoo reports `still`, which must display as `online` while normalized status remains online.
- Baanoo reports `offline (20hours+)`, which must remain offline and retain the duration label.
- Battery is absent, malformed, or outside 0–100; ignore it and show the not-reported fallback.
- Device status is unknown; keep normalized status unknown rather than treating it as online.
- Equipment power differs from IoT connectivity; preserve the independent power-state value.

---

### Task 1: Parse Baanoo device status and battery

**Files:**

- Modify: `lib/iot/baanool-parser.ts`
- Test: `lib/iot/baanool-parser.test.ts`

**Interfaces:**

- Produces `BaanoolTestTelemetry.statusLabel: string` and optional `batteryPercent: number`.
- Keeps `status` normalized to `"online" | "offline" | "unknown"` and `powerState` independent.

- [ ] **Step 1: Add failing parser tests**

Add tests that parse `status: still` as `status: "online"` and `statusLabel: "online"`; parse `status: offline (20hours+)` as offline while preserving that label; parse `Battery: 100` as `batteryPercent: 100`; omit missing or invalid battery; and keep the existing power-state extraction independent.

- [ ] **Step 2: Run the parser tests and confirm the new cases fail**

Run: `npm test -- lib/iot/baanool-parser.test.ts`
Expected: existing cases pass; new status-label and battery assertions fail.

- [ ] **Step 3: Extend `parseBaanoolDeviceText`**

Capture the complete status text for the device panel. Normalize `still` and `online` to online, any status beginning with `offline` to offline, and all other labels to unknown. Return `statusLabel` as `online` for online readings, retain the complete offline label, and use `unknown` otherwise. Parse `Battery:` as an optional numeric percentage; omit absent, malformed, non-finite, or out-of-range values.

- [ ] **Step 4: Run parser tests**

Run: `npm test -- lib/iot/baanool-parser.test.ts`
Expected: all parser tests pass.

### Task 2: Persist and display owner telemetry readings

**Files:**

- Modify: `types/asset.ts`
- Modify: `app/owner/equipment/new/page.tsx`
- Modify: `functions/src/index.ts`
- Modify: `functions/src/index.test.ts`
- Modify: `components/iot-telemetry-panel.tsx`
- Test: `components/iot-telemetry-panel.test.tsx`
- Modify: `app/owner/equipment/[equipmentId]/page.tsx`

**Interfaces:**

- Consumes Task 1's `statusLabel` and optional `batteryPercent` parser output.
- Produces `AssetIoTTelemetry.statusLabel: string` and optional `batteryPercent: number`.
- `IoTDeviceReadings`, exported from `components/iot-telemetry-panel.tsx`, accepts `{ statusLabel?: string; batteryPercent?: number | null }` and shows `Not reported` when either value is unavailable.

- [ ] **Step 1: Add failing create, refresh, and display tests**

Extend the `createEquipment` test input and assertion to verify the normalized status, display label, and valid battery are persisted. Add a `refreshBaanoolEquipmentTelemetry` test asserting the same fields are written by the polling path. Extend the existing IoT telemetry panel test to assert `online` and `100%` display, plus `Not reported` when battery is absent.

- [ ] **Step 2: Run the focused tests and confirm new assertions fail**

Run: `npm test -- functions/src/index.test.ts components/iot-telemetry-panel.test.tsx`
Expected: existing tests pass; new telemetry and UI assertions fail.

- [ ] **Step 3: Persist the telemetry fields**

Add the optional fields to `AssetIoTTelemetry` and the equipment-create telemetry input type. In both `createEquipment` and `refreshBaanoolEquipmentTelemetry`, persist a bounded status label, normalized status, and a battery percentage only when it is finite and between 0 and 100. Omit a missing or invalid battery field. Keep `powerState` behavior unchanged.

- [ ] **Step 4: Render the readings on the owner equipment page**

Export a tested `IoTDeviceReadings` component from the existing telemetry panel module and use it both in that panel and in the owner equipment details grid. Include parsed readings in the initial equipment-create telemetry payload so values appear before the next poll.

- [ ] **Step 5: Run focused tests and function type-check**

Run: `npm test -- functions/src/index.test.ts components/iot-telemetry-panel.test.tsx`
Expected: all selected tests pass.

Run: `npm --prefix functions run build`
Expected: TypeScript build succeeds.

### Task 3: Change the shared IoT poll interval

**Files:**

- Modify: `lib/iot/poll-scheduler.ts`
- Test: `lib/iot/poll-scheduler.test.ts`

- [ ] **Step 1: Update the cadence test**

Change the one-minute test to assert no second poll at 29,999 ms and a second poll at 30,000 ms. Change the in-flight test's timer advances to 30,000 ms.

- [ ] **Step 2: Run the polling tests and confirm the new cadence test fails**

Run: `npm test -- lib/iot/poll-scheduler.test.ts`
Expected: the 30-second cadence assertion fails against the 60-second implementation.

- [ ] **Step 3: Set `POLL_INTERVAL_MS` to 30,000**

Keep the immediate first poll and in-flight guard unchanged.

- [ ] **Step 4: Run focused verification**

Run: `npm test -- lib/iot/baanool-parser.test.ts lib/iot/poll-scheduler.test.ts functions/src/index.test.ts components/iot-telemetry-panel.test.tsx`
Expected: all selected tests pass.

Run: `npm run typecheck`
Expected: TypeScript check succeeds.
