# Server-Side IoT Polling Design

## Intent

Keep observing connected BAANOO equipment while asset owners are signed out, so power-on/off transitions still create work-session logs. Preserve the current 30-second sampling target without paying for an always-running worker.

## Goals

- Poll connected equipment independently of browser sessions.
- Sample twice per minute, approximately 30 seconds apart.
- Reuse the existing BAANOO reader and work-log transition behavior.
- Keep polling failures in server logs; do not expose them as live UI errors.
- Avoid duplicate browser and server polling.

## Non-goals

- Replace BAANOO portal scraping before the manufacturer provides its GPRS/API integration.
- Guarantee exact wall-clock delivery; Cloud Tasks and external portal responses can be delayed.
- Change manual IoT refresh behavior.

## Approaches

- **Firebase schedule plus Cloud Tasks (selected):** one low-frequency scheduler enqueues two tasks per minute at 30-second offsets. Tasks run only while polling and fit the stated low-cost goal.
- **A scheduled function sleeping between polls:** simpler, but pays for idle runtime and holds a function open for half of every minute.
- **Always-on worker:** closest to a continuous loop, but adds ongoing compute cost and operations overhead.

## Design

An `onSchedule` function runs once per minute and enqueues two lightweight Cloud Tasks with dispatch times 30 seconds apart. A Firestore marker prevents duplicate task pairs if the scheduler retries. The task queue allows one active poll batch at a time.

Each task queries connected equipment with the Admin SDK, requests telemetry from the existing BAANOO server route using a Google-signed service identity token, and writes successful readings through shared server-side persistence logic. That logic retains the existing power-state transaction and work-log creation/closure behavior. Per-device failures are logged safely and do not stop the rest of the batch.

Remove automatic polling from the signed-in owner shell to avoid duplicated portal requests; keep the equipment page's manual refresh. Protect the server polling action by verifying both the token audience and the expected Firebase Functions service account.

At two task dispatches per minute, expected usage is about 86,400 tasks and function invocations monthly. Cloud Tasks' first million billable operations and Cloud Functions' first two million invocations are no-cost; compute, Firestore usage, and Vercel execution remain usage-dependent and are not guaranteed to be free.
