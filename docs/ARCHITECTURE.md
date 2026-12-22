# Architecture

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## System
```mermaid
flowchart LR
  P[Patient on WhatsApp] <--> M[Meta Cloud API]
  S[Clinic staff] --> W
  subgraph V[Vercel bom1 - Next.js]
    W[Dashboard]
    H[Webhooks and Flow endpoint]
    J[Job runner /api/jobs/drain]
    SIM[Simulator - non-production only]
  end
  subgraph DB[Supabase Mumbai]
    PG[(Postgres + RLS)]
    CR[Cron]
    AU[Auth]
  end
  M -- webhooks --> H
  H -- save event --> PG
  CR -- pg_net, only if work is due --> J
  J <--> PG
  J -- send --> M
  W --> PG
  W --> AU
  RZ[Razorpay - clinic's account] -- webhooks --> H
  J --> RZ
  SIM --> H
  V --> SE[Sentry]
```

## Request paths
- **Dashboard:** server components and server actions use the signed-in user's client, so RLS applies.
- **Webhooks:** verify signature on the raw body, save one `webhook_events` row per message or status, return 200. Then `after()` runs the job runner at once for low latency. `after()` is best effort, so Cron is the guarantee.
- **Flow endpoint:** synchronous; decrypts, reads or holds slots, encrypts the reply.
- **Jobs:** Cron runs every 10 seconds and calls the runner only when work is due. The runner claims rows with a short lease (`claim_events`, `claim_messages`) and marks each done after success.

## Queues and crons
The tables are the queues.

| Work | Table | Claimed by |
|---|---|---|
| Bot replies, delivery and template statuses | `webhook_events` | `claim_events` |
| Turning alerts and reminders into messages | `notices` | `claim_notices` |
| Sending | `messages` (status `queued`) | `claim_messages` |

| Cron | Every | Does |
|---|---|---|
| drain | 10 s | Call the job runner if work is due |
| holds | 1 min | Expire unpaid or unconfirmed holds |
| reminders | 1 min | Add due reminders and follow-ups to `notices` |
| monitor | 5 min | Call `/api/jobs/monitor`: stalls, failure rate, account problems, reported to Sentry |
| retention | daily, 03:00 IST | Apply retention rules, trim cron history |

## Exactly-once behaviour
- **Inbound:** `webhook_events` is unique on `(provider, event_key)`. One Meta POST can hold many messages and statuses, so each becomes its own row.
- **Ordering:** only the oldest unprocessed event of each sender is claimed, under a one-minute lease.
- **Outbound:** every message is a `messages` row with a unique `dedupe_key`, for example `reply:{event}:{n}`. The bot's new state and its replies are saved in one transaction (`finish_event`).
- **Retries:** after 1 min, 5 min, 15 min, 1 h, 4 h; then `failed`. Permanent errors fail at once. A message past `send_before` is cancelled.
- **Unknown outcome:** if a send times out or the runner dies mid-send, Meta may already have it. The row becomes `unknown` and is **not** resent automatically. A missed message is better than a duplicate charge and a confused patient.

## Failure behaviour
If Meta is down, messages wait and retry; booking, calendar and queue keep working because they need only the database.

## Booking sequence
```mermaid
sequenceDiagram
  actor P as Patient
  participant M as Meta
  participant A as App
  participant D as Postgres
  P->>M: "Hi"
  M->>A: webhook (signed)
  A->>D: save event
  A-->>M: 200
  A->>D: process: contact, conversation, language
  A->>M: menu
  P->>M: Book
  A->>M: Flow (or list)
  P->>M: branch, doctor, date
  M->>A: data_exchange
  A->>D: free slots
  P->>M: slot
  A->>D: create_booking (hold) - constraint checked, 5 min expiry
  alt taken
    A->>M: "Just taken", fresh slots
  else held
    P->>M: Confirm
    A->>D: confirm_appointment()
    A->>D: outbox: confirmation
    A->>M: confirmation (free-form, window open)
  end
  Note over D,A: Later, cron adds reminder notices, sent as templates
```

## Appointment states
```mermaid
stateDiagram-v2
  [*] --> held: WhatsApp slot chosen
  [*] --> booked: staff books
  [*] --> checked_in: walk-in
  held --> booked: confirmed or paid
  held --> expired: timeout
  booked --> checked_in
  booked --> cancelled
  booked --> rescheduled: replaced by new booking
  booked --> no_show
  checked_in --> with_doctor
  checked_in --> cancelled
  checked_in --> no_show: left before being seen
  with_doctor --> completed
  no_show --> checked_in: arrived late
  completed --> [*]
  cancelled --> [*]
  expired --> [*]
  rescheduled --> [*]
```
Transitions are enforced by a database trigger. Every change writes an `appointment_events` row.

## Slot engine
One SQL function, `app.sittings`, turns weekly hours into the slots or queues of a date, minus holidays and leave. `available_slots` uses it to show free places and `create_booking` uses it to accept a time, so they cannot disagree. The database constraint is the final guard against double booking.
## Simulator
`/dev/simulator` shows a phone-like chat for the signed-in clinic. It builds Meta-shaped payloads and runs them through the same storing, bot and sending code as real webhooks; only the final call to Meta is skipped. It does not draw Flows. It works only with `WHATSAPP_MODE=simulator`, and production refuses to build in that mode.
