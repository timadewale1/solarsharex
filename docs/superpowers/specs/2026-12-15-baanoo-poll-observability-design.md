# BAANOO Poll Observability

## Intent

Make it possible to tell from Firebase logs whether a scheduled poll found connected equipment, attempted the Vercel request, received a response, and persisted telemetry.

## Approaches

- **Stage-level structured logs (selected):** use the existing Firebase logger for task start, outbound request start, response receipt, and per-batch persistence summary. Include the minute key, batch number/counts, status, request ID, duration, and a sanitized error code. Do not log request payloads, tokens, or telemetry values.
- **Per-device success logs:** provide more detail, but increase log volume and expose equipment identifiers without helping establish whether the end-to-end batch succeeded.
- **External tracing:** adds deployment/configuration work beyond what is needed; the current Firebase task can report the relevant stages itself.

## Constraints

- Keep the existing 30-second task cadence, endpoint, and retry behavior unchanged.
- Log transport failures and rethrow them so Cloud Tasks retains its retry behavior.
- Continue logging per-device failure details through the existing safe fields.

## Acceptance

Firebase logs distinguish no connected devices from a task that attempts the Vercel POST, receives its response, and completes telemetry persistence. Failed outbound requests remain failures and include a structured stage and safe error code.
