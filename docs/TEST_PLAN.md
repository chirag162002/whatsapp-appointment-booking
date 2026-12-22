# Test plan

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## Layers
| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | Slot engine, time conversion, bot state machine, retry rules, signatures, encryption |
| Database | Vitest against local Supabase | Constraints, SQL functions, RLS |
| Integration | Vitest | Webhook → queue → outbox using the fake WhatsApp client |
| End to end | Playwright | Staff journeys and simulator journeys, desktop and 360 px |
| Manual | Meta test number, Razorpay test mode | Real templates, Flow, payments |

Everything except the manual layer runs with no Meta account.

## Must-pass tests
| Rule | Test |
|---|---|
| No double booking | 50 parallel holds for one seat: exactly 1 succeeds. Capacity 3: exactly 3. Overlapping slot lengths, buffers, two branches |
| Tokens | 100 parallel requests: unique numbers, never above the maximum |
| Holds | Expire; slot returns; confirm after expiry fails |
| Tenant isolation | For every table: clinic A cannot select, insert, update or delete clinic B's rows; anonymous gets nothing; doctor sees only own. A meta-test fails if a table lacks RLS or a test |
| Webhooks | Bad signature rejected; same event twice processed once; batch of many; out-of-order statuses |
| Reminders | Cron run twice, runner killed mid-send, reschedule, cancel: never two sends, never a stale one |
| Window and opt-in | Free text blocked after 24 h; marketing blocked without consent; STOP cancels queued sends |
| Retries | Backoff schedule; final failure appears in dashboard |
| Outage | With the fake client failing, staff book and run the queue |
| Time | Around midnight IST, month end; server in UTC |
| Language | Every key exists in en and hi; button and row titles fit limits |
| Privacy | Logs and Sentry events contain no full phone numbers |

## Load (Phase 8)
Year-one peak assumption: 100 clinics, 10,000 appointments a day, much of it in a few hours.
- Webhooks: sustain 100 requests per second, median under 250 ms, fewer than 1% over 1 s.
- 2,000 reminders due in one minute are sent within 10 minutes.
- Calendar loads under 1.5 s with a year of data.

Run against the test project with the fake WhatsApp client, never against Meta or production.

## Before each commit
`npm run lint`, `npm run typecheck`, `npm test`; `npm run test:e2e` at the end of each phase.
