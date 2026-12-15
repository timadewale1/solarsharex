# IoT Location Notification Threshold

## Intent

Stop GPS jitter from generating equipment-location notifications while still alerting users when a device has moved a meaningful distance.

## Approaches

- **Distance threshold between consecutive readings (selected):** calculate great-circle distance and include location among changed notification fields only at 100 meters or more. This is small, stateless, and fits the existing telemetry-update trigger.
- **Coordinate rounding:** suppresses small shifts but changes behavior with latitude and does not express a clear physical movement threshold.
- **Persist a last-notified location:** detects gradual movement across many small readings, but requires new Firestore state and trigger-loop safeguards.

## Constraints

- Leave persisted telemetry coordinates at full precision.
- Preserve notifications for status, power, ACC, and signal changes.
- Do not notify for an initial or invalid coordinate pair because neither establishes measurable movement.
- No location-accuracy measurement is currently available in the BAANOO telemetry payload.

## Decision

Use a 100-meter minimum movement between the immediately previous and current readings. Treat movement at the threshold as notable. This is a conservative default for stationary irrigation pumps; it may ignore movement spread across several smaller polling intervals, but avoids introducing additional Firestore state.
