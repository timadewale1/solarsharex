# Baanoo Device Status and Battery

## Intent

Show asset owners the IoT device's own status and battery level on equipment details, with readings refreshed every 30 seconds.

## Goals and constraints

- Keep equipment power (`on` / `off`) distinct from IoT connectivity status.
- Normalize Baanoo's `still` status to `online` in the app, retain useful offline duration text such as `offline (20hours+)`, and keep the existing online/offline/unknown status available to logic.
- Parse and persist a battery percentage only when Baanoo reports a valid value from 0 to 100.
- Keep missing battery readings optional and display them as not reported.
- Retain the existing poller's immediate first refresh and in-flight request guard.
- Do not add a new provider integration or change notification behavior.

## Approaches

1. **Persist a display label and normalized status with optional battery (recommended).** Extend the existing parser and telemetry callable, then show device status and battery on the owner equipment details page. The UI shows `online` for Baanoo's `still` state, preserves useful offline duration text, and existing logic can continue to rely on normalized status.
2. **Persist normalized status only.** Smaller data shape, but it drops useful provider details such as the offline duration.
3. **Display values only in page-local state.** Avoids a persistence change, but readings are lost on navigation and are separate from the existing 30-second owner polling flow.

## Proposed implementation

Extend the Baanoo parser to capture the status label and optional battery field. Map labels beginning with `offline` to offline, `still` to online, and unrecognized labels to unknown. Display `online` for `still`; retain an offline duration in its displayed label when Baanoo provides one. Validate battery values as finite percentages in the 0–100 range. Persist the displayed label, normalized status, and valid battery through the current equipment telemetry flow. Add the device status and battery to the asset owner's equipment details, leaving the equipment power field separate. Change the shared IoT poll interval from 60 seconds to 30 seconds.

## Verification

Add focused parser tests for `still`, `offline (20hours+)`, battery values, and missing battery. Update the polling test to assert the 30-second cadence and preserve the existing no-overlap behavior. Run the focused tests and relevant type-check.
