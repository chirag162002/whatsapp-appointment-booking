# API

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

The dashboard uses **server actions**, not a public REST API. HTTP routes exist only for outside callers and downloads.

## HTTP routes
| Route | Method | Caller | Auth |
|---|---|---|---|
| `/api/webhooks/whatsapp` | GET | Meta verification | `hub.verify_token`; reply with `hub.challenge` |
| `/api/webhooks/whatsapp` | POST | Meta | `X-Hub-Signature-256`, HMAC-SHA256 of raw body with app secret |
| `/api/whatsapp/flow` | POST | Meta Flows | Same signature, plus payload encryption |
| `/api/webhooks/razorpay/{publicId}` | POST | Razorpay | `X-Razorpay-Signature` with that clinic's webhook secret |
| `/api/whatsapp/signup` | POST | Embedded Signup result, or manual connect | Session: owner (signup) or platform admin (manual); same origin |
| `/api/dev/simulator` | GET, POST | Simulator page | Session: owner or receptionist; off unless `WHATSAPP_MODE=simulator` |
| `/api/jobs/monitor` | POST | Supabase Cron | `Authorization: Bearer <JOBS_SECRET>` |
| `/api/jobs/drain` | POST | Supabase Cron | `Authorization: Bearer <JOBS_SECRET>` |
| `/api/exports/{type}` | GET | Staff browser | Session, `can_export`; audited |
| `/api/payments/keys` | POST | Owner's browser | Session, same origin |
| `/api/dev/pay` | POST | Simulator only | Session; off in production |
| `/api/exports/reports` | GET | Owner's browser | Session |
| `/api/exports/data/{requestId}` | GET | Owner's browser | Session |
| `/api/health` | GET | Uptime monitor | None; returns only ok/degraded |

## Server actions
Every action: check session, check role, validate with Zod, call the database, audit if sensitive.

| Area | Actions |
|---|---|
| Auth | signIn, signOut, acceptInvite, setPassword |
| Onboarding | createBranch, saveDoctor, saveService |
| Schedule | addSitting, removeSitting, addTimeOff, removeTimeOff |
| Booking | bookAppointment (walk-ins too), rescheduleAppointment, setStatus (cancel too), announceDelay |
| Patients | savePatient, mergePatients, recordConsent; addDataRequest, closeDataRequest, eraseContact |
| Inbox | markRead, takeOver, handBack, sendReply, sendDetails, retryMessage, markHandled |
| Payments | recordPayment, sendPaymentLink, refundPayment, resolvePayment, savePayMode. Receipts are the page `/payments/{id}` |
| Messaging | scheduleFollowUp, cancelFollowUp, sendBroadcast, saveNotifications, resumeSending |
| Staff | inviteStaff, updateMembership, deactivate, saveNotificationSettings |
| Platform | createClinic, setClinicStatus, savePlan, setSubscription, createInvoice, closeInvoice |

## Webhooks
**WhatsApp.** One callback for the app. The clinic is found from `metadata.phone_number_id`. Handled: `messages` (inbound and statuses), template status, account and quality updates. Unknown numbers and types are saved and ignored. Meta retries failures for up to 7 days and may send duplicates. Status order is not guaranteed: a status only moves forward.

**Razorpay.** Events: `payment_link.paid`, `payment_link.expired`, `payment_link.cancelled`, `refund.processed`, `refund.failed`. Idempotency key: `x-razorpay-event-id`. Must answer within 5 seconds.

Both: invalid signature → 401, nothing stored. Valid → stored and 200, even if processing later fails (we retry ourselves).

## Flow endpoint
Body has `encrypted_flow_data`, `encrypted_aes_key`, `initial_vector`. Decrypt the AES key with our RSA private key (OAEP SHA-256), data with AES-GCM; reply encrypted with the IV inverted, base64 as plain text. `ping` returns `{"data":{"status":"active"}}`. Decryption failure → 421. The `flow_token` is a signed, expiring reference to the conversation; it is checked before any data is returned.

## Errors
Actions return `{ ok: false, code, message, fields? }`. Messages are safe to show; details go to Sentry.

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | No session or bad signature |
| `FORBIDDEN` | 403 | Role or permission missing |
| `NOT_FOUND` | 404 | Also used for other clinics' records |
| `VALIDATION` | 422 | Bad input |
| `SLOT_TAKEN` | 409 | Constraint hit (`23P01`) |
| `SESSION_FULL` | 409 | No tokens left |
| `HOLD_EXPIRED` | 409 | Confirm after expiry |
| `OUTSIDE_WINDOW` | 409 | Free text after 24 h |
| `OPTED_OUT` | 409 | Recipient opted out |
| `CLINIC_SUSPENDED` | 403 | Read-only |
| `UPSTREAM` | 502 | Meta or Razorpay failed |
| `INTERNAL` | 500 | Unexpected |

## Sending errors from Meta
| Codes | Action |
|---|---|
| 130429, 131056, 131057, 5xx | Retry with backoff |
| 131047 | Window closed: use the template version, or fail |
| 131026, 131050, 132000, 132001 | Fail at once, show reason |
| 131049 | Marketing limit: do not retry for 24 h |
| 131042, 131031, 368 | Account problem: pause this number, alert owner and admin |

## Rate limits
Login is limited by Supabase Auth. Inbound bot replies are capped per contact (default 30 per hour) to stop loops and cost abuse. Sends are paced per number, within Meta's default 80 messages per second.
