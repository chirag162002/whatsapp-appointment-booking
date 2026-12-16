# Architecture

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
    Q[[Queues]]
    CR[Cron]
    AU[Auth]
  end
  M -- webhooks --> H
  H -- save event + enqueue --> PG --- Q
  CR -- pg_net, only if work is due --> J
  J <--> Q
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
- **Webhooks:** verify signature on the raw body, call `ingest_webhook` (one transaction: insert event, enqueue), return 200. Then `after()` runs the job runner at once for low latency. `after()` is best effort, so Cron is the guarantee.
- **Flow endpoint:** synchronous; decrypts, reads or holds slots, encrypts the reply.
- **Jobs:** Cron runs every 10 seconds and calls the runner only when a queue has visible messages. The runner reads a batch with a visibility timeout and archives each message after success.

## Queues and crons
| Queue | Work |
|---|---|
| `inbound` | Process webhook events (bot, statuses, payments) |
| `outbound` | Send WhatsApp messages |
| `tasks` | Provision templates and Flow, broadcasts, exports |

| Cron | Every | Does |
|---|---|---|
| drain | 10 s | Call the job runner if work is due |
| reminders | 1 min | Insert due reminders into outbox |
| holds | 1 min | Expire unpaid or unconfirmed holds |
| monitor | 5 min | Check stalls and failure rate, report to Sentry |
| retention | daily | Apply retention rules, trim cron history |

## Exactly-once behaviour
- **Inbound:** `webhook_events` is unique on `(provider, event_key)`. One Meta POST can hold many messages and statuses, so each becomes its own row.
- **Ordering:** a conversation is leased (`locked_until`) while one of its events is processed; others are retried shortly after.
- **Outbound:** every message is an `outbound_messages` row with a unique `dedupe_key`, for example `reminder24:{appointment}:{start_at}`.
- **Retries:** after 1 min, 5 min, 15 min, 1 h, 4 h; then `failed` and shown in the dashboard. Permanent errors (not on WhatsApp, template rejected, opted out) fail at once. A retry is dropped if the message is no longer useful (reminder after the appointment).
- **Unknown outcome:** if a send times out or the runner dies mid-send, Meta may already have it. The row becomes `unknown` and is **not** resent automatically. A missed message is better than a duplicate charge and a confused patient. Staff can resend.

## Failure behaviour
If Meta is down, messages wait and retry; booking, calendar and queue keep working because they need only the database. After repeated failures the runner pauses sends for that number for a few minutes.

## Booking sequence
```mermaid
sequenceDiagram
  actor P as Patient
  participant M as Meta
  participant A as App
  participant D as Postgres
  P->>M: "Hi"
  M->>A: webhook (signed)
  A->>D: save event + enqueue
  A-->>M: 200
  A->>D: process: contact, conversation, language
  A->>M: menu
  P->>M: Book
  A->>M: Flow (or list)
  P->>M: branch, doctor, date
  M->>A: data_exchange
  A->>D: free slots
  P->>M: slot
  A->>D: hold_slot() - constraint checked, 5 min expiry
  alt taken
    A->>M: "Just taken", fresh slots
  else held
    P->>M: Confirm
    A->>D: confirm_appointment()
    A->>D: outbox: confirmation
    A->>M: confirmation (free-form, window open)
  end
  Note over D,A: Later, cron inserts reminders, sent as templates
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
`/dev/simulator` shows a phone-like chat. It builds Meta-shaped payloads, signs them with the test app secret and posts them to the real webhook. In simulator mode the WhatsApp client writes to the screen instead of calling Meta, including templates, Flows, statuses and forced errors. It is disabled in production by environment check.
