# Progress

**Next step:** work through [SALE_CHECKLIST.md](SALE_CHECKLIST.md).

## Simplified to one clinic (2026-12-22, your decision)
The product is now WhatsApp booking and a dashboard for **one clinic**. Where the older sections and docs below differ, this section is right.

**Kept:** WhatsApp booking, rescheduling and cancelling, confirmations and reminders; Today (Arrived, Done, No-show); Add booking; Patients; Settings (clinic, doctors, services and fees, timings and holidays, WhatsApp); one login; the public privacy notice.

**Removed:** many clinics and the platform admin, online payments, subscription billing, broadcasts, reports, follow-ups, the chat inbox, staff roles, two-step sign-in, the audit and privacy screens, the queue and calendar screens, patient merge, CSV export, Meta's Embedded Signup.

Choices made while cutting:
- The code is deleted and stays in Git history (last full version: `0b0f2af`). Database tables are left in place, unused, so nothing is lost and it can be undone.
- One new migration (010) lets a patient go from Arrived straight to Done.
- Today has a small month and arrows to look at other days.
- A message that did not reach a patient still shows on every screen with their number, so someone can phone them.
- "Talk to staff" in the chat became "Call the clinic": there is no inbox to reply from.
- WhatsApp is connected by pasting three values from Meta.
- The owner can download or erase a patient's data from the patient page.

### Verify
1. Start Docker, then `npx supabase start` and `npx supabase migration up`.
2. `npm run clinic:setup -- you@example.com "Your Clinic" 9876543210`, then open the printed link and set a password.
3. `npm run dev`, sign in, add a doctor, a service and timings under Settings.
4. Open `/dev/simulator`, send "Hi" and book. The booking appears on Today.

## End-to-end test (2026-12-22)
All checks passed (193 unit and database, 6 browser) and every screen and the chat (English, Hindi) were used by hand on the simulator. Fixed: "Walk-in" was lost after finding or adding a patient; "Booked." stayed on a cancelled appointment; demo data had no opening hours. The "Please phone" list now shows the name and reason. Left as is: the bot stops replying after 30 messages to one patient in an hour.

## Ready to sell: security and policy (2026-12-22)
Added: privacy and terms pages (English, Hindi), privacy contact, patient data download and erase, typed chat text no longer kept, emergency reply (112), limit of 6 upcoming bookings per number, extra security headers. Migration 011. Findings and known gaps: [SECURITY_COMPLIANCE.md](SECURITY_COMPLIANCE.md). Draft agreements: `docs/legal/`.

Verify: Settings, Clinic (save a privacy contact, open both pages); a patient's page (download, erase a test patient); in the simulator send "emergency".

## Glass look (2026-12-22, from your reference picture)
White and blue glass, a top menu instead of the sidebar, and on Today a month to pick a day and the day's doctors. Today has a Day view (the list with buttons) and a Week view (a grid by hour, at your request); Day is the default because that is where patients are marked Arrived and Done. Only the top bar and pop-ups blur, to avoid the lag of the first glass try.

## Phases
- [x] **0 Docs** (approved 2026-12-16)
- [x] **1 Setup, login, clinics, roles** (built 2026-12-16): scaffold, lint and tests, local Supabase, tenancy tables and RLS, sign-in, invite and reset links, role guards, clinic create/suspend, staff, audit log, Sentry wiring
- [x] **3 Dashboard booking and queue** (built 2026-12-16): patients and consent, phone and walk-in booking, reschedule, cancel, calendar, live queue, delay, merge, CSV export
- [x] **4 WhatsApp** (built 2026-12-16, tested with the simulator only): signed webhook, saved events, job runner and outbox, bot in English and Hindi, booking form, Embedded Signup and manual connect, utility templates, simulator, privacy page
- [x] **5 Reminders and inbox** (built 2026-12-16, tested with the simulator only): 24-hour and 2-hour reminders, confirmation, delay, cancel and move alerts, template buttons, staff inbox, failed messages, follow-ups, broadcasts, reminder settings, job monitoring
- [x] **6 Payments** (built 2026-12-16, tested with simulated payments only):
- [x] **7 Reports and platform admin** (built 2026-12-16): clinic reports with CSV, plans, subscriptions and invoices, usage with cost estimate, health screen, `/api/health`
- [ ] **8 Launch**: the software part is built (2026-12-16): two-step sign-in, content security policy, privacy requests and erasure, retention, send pause. The rest is under **Before launch** and needs accounts or people

## Verify Phase 8
1. `npx supabase stop`, then `npx supabase start` (turns two-step sign-in on locally), `npx supabase migration up`, `npm run dev`.
2. `npm test`, then `npm run test:e2e` (stop `npm run dev` first).
3. Sign in as platform admin: you must set up an authenticator app (any one, for example Google Authenticator).
4. As an owner: **Two-step sign-in** in the menu turns it on. Sign out and in again.
5. On a patient's page: record a **Privacy request**. Under **Privacy**, download their data, or erase a deletion request.

## Before launch
Needs you:
- [ ] Items under **Start now** below, and the open questions
- [ ] Lawyer: privacy notice, clinic agreement, retention periods, the 30-day response time for privacy requests
- [ ] Name an incident owner and a public grievance contact; add the contact to the privacy notice
- [ ] In Meta, create a Facebook Login for Business configuration for Embedded Signup **v4** (v2 and v3 ended on 15 October 2026)

Needs the cloud projects first (I can do these with you):
- [ ] Deploy to the test project; first real runs against Meta's test number and Razorpay test keys
- [ ] Check Meta's sign-up window works under the content security policy; only its script address is documented
- [ ] Load test (TEST_PLAN.md) and restore drill (DEPLOYMENT.md)
- [ ] Sentry project, alerts and an uptime monitor on `/api/health`

## Left open
- **Nothing has run against real Razorpay**, not even with test keys. Request and webhook shapes follow the current docs.
- A link sent by staff for an already booked visit stays payable until the visit (at least 20 minutes).
- No online payment for bookings made at the desk unless staff send the link. No partial online payments.
- Receipts are not GST invoices.
- **Nothing has run against real Meta.** Sending, templates, button taps, Embedded Signup and the booking form are tested only with the simulator and our own test messages.
- A clinic connected before Phase 6 must reconnect WhatsApp to submit the newer templates (`followup_reminder`, `clinic_update`, `payment_link`, `payment_receipt`).
- Alerts to a clinic are banners on the dashboard. There are no emails to owners (no email service); Sentry emails the platform team.
- Agreement to offers and news can be recorded only at the desk, not in the chat.
- Platform invoices are a record only: not GST tax invoices, not sent to the clinic, and clinics cannot see them in their dashboard. Plans limit nothing.
- Invoices are created one at a time; there is no automatic monthly run.
- Usage costs use third-party rates and ignore any free allowance.
- Meta's Marketing Messages API is not built (see below).
- Patients and appointments are not anonymised automatically after inactivity. It cannot be undone, so it waits for the lawyer's answer on the period.
- Erasure keeps consent records (their evidence can be a WhatsApp message id) and audit entries. Backups age out in 7 days; after a restore, erase again.
- A lost authenticator is reset by you: `npm run admin:reset-mfa -- <email>`. There are no recovery codes.
- Meta's sign-up window has not been tried under the content security policy.
- The privacy notice is placeholder text until the lawyer reviews it.
- The menu wraps to several rows on a phone.
- Hours are changed by removing and adding them again.

## Decisions
| Date | Decision | Why |
|---|---|---|
| 2026-12-16 | Each clinic has its own WhatsApp number, via Embedded Signup (you) | Clinic identity; scales |
| 2026-12-16 | Patient fees go to the clinic's own Razorpay account (you) | Platform never holds money |
| 2026-12-16 | Clinic pays Meta; platform charges a subscription, invoices marked paid (you) | No metering wallet |
| 2026-12-16 | Doctor time is the only booking resource (you) | Simple constraint |
| 2026-12-16 | Design for ~100 clinics, ~100 appointments/day each (you) | |
| 2026-12-16 | TypeScript 6, not 7 | Lint tooling support |
| 2026-12-16 | Exclusion constraint with seat numbers | Capacity without app-level locking |
| 2026-12-16 | Encrypt tokens in the app, not Vault | Dump alone is useless; restores are simple |
| 2026-12-16 | Identify patients by WhatsApp user ID and phone | Phone can be missing from webhooks |
| 2026-12-16 | Ambiguous sends are not auto-retried | No duplicate reminders |
| 2026-12-16 | Copyable invite links, no SMTP | No new service |
| 2026-12-16 | Super admins cannot read patient data | Least privilege |
| 2026-12-16 | No reminders 21:00–08:00 IST | Courtesy, fewer blocks |

| 2026-12-16 | A password link is refused for accounts that also belong to another clinic or are platform admins | The link gives control of the account |
| 2026-12-16 | Invite token sits in the URL fragment and is used only on submit | Not logged; link previews cannot consume it |
| 2026-12-16 | Staff writes go through SQL functions; tables are read-only to users | Permission check and audit cannot be skipped |
| 2026-12-16 | Super-admin MFA and Content-Security-Policy move to Phase 8 | Must be done before launch |
| 2026-12-16 | Branch limits for receptionists move to Phase 2 | Branches do not exist yet |
| 2026-12-16 | Realtime, storage and other unused local services are off | Saves memory; Realtime returns in Phase 3 |
| 2026-12-16 | ESLint 9 although it is no longer supported | Next.js's lint plugins do not support 10 yet |

| 2026-12-16 | Slots are computed once, in the database | What is shown and what is accepted cannot differ |
| 2026-12-16 | Slot length comes from the schedule; services differ only by fee | Simplest; a per-service length can be added later |
| 2026-12-16 | One booking at a time per doctor (advisory lock) on top of the constraint | Racing requests queue instead of deadlocking |
| 2026-12-16 | Leave during part of a token sitting does not close the queue | A token has no fixed time |
| 2026-12-16 | Setup tables are edited directly under row-level security, with audit triggers | Plain forms; replaces "all writes through functions" for setup only |
| 2026-12-16 | Live queue: the database sends an empty "changed" signal on a private per-clinic channel; screens reload through row-level security | No patient data on the channel; doctor and branch limits cannot be bypassed |
| 2026-12-16 | If the live connection drops, screens poll every 15 seconds and say so | Stale lists must be visible |
| 2026-12-16 | Walk-ins are checked in as they are booked, today only | They are already at the desk |
| 2026-12-16 | Reschedule makes a new appointment and marks the old one, in one transaction | History is kept; the old place is never lost on failure |
| 2026-12-16 | Consent is one row per grant or withdrawal; changing a phone number withdraws opt-ins | Permission was given for the old number |
| 2026-12-16 | An appointment is its own page, not a drawer | Works on phones and can be linked |
| 2026-12-16 | Database tables are the queues; pgmq is not used | Events and messages are saved anyway; one place to look and to test |
| 2026-12-16 | One `messages` table for both directions, also the outbox | A chat is one query; no copying after sending |
| 2026-12-16 | A number is linked only by the server, after Meta confirms the token controls it | Nobody can claim another clinic's number |
| 2026-12-16 | The booking form uses Flow data API 3.0, Graph API v27.0 | Meta's docs disagree about 4.0; recheck with a real account |
| 2026-12-16 | Lists offer up to 21 free days, nine to a page with **More** | No separate "Later date" step |
| 2026-12-16 | Patients asking for staff are listed on **Today** until the inbox exists | Nobody is left waiting unseen |
| 2026-12-16 | Unprocessed events are retried 6 times, then kept with their error | A bad event cannot block a chat for good |
| 2026-12-16 | Alerts are rows in `notices`, made by a database trigger or the reminder job, and turned into messages by the runner | No staff action can forget to tell the patient; one place to check consent |
| 2026-12-16 | A tapped template button is matched by the message it was on (`context.id`), not a payload we set | Meta documents the first; I found no official page for the second |
| 2026-12-16 | A reminder that would fall at night moves: day-before to 8 pm, 2-hour to 8 am or not at all | As specified |
| 2026-12-16 | Consent is checked again just before sending | It can be withdrawn while a message waits |
| 2026-12-16 | A number with an account problem is paused until the owner presses **Fixed** or reconnects | Stops a growing pile of failures |
| 2026-12-16 | Replies typed by staff end the bot's turn until handed back | Two voices in one chat confuse patients |
| 2026-12-16 | A chat booking that must be paid is held 16 minutes, and the link expires with it | Razorpay links cannot live less than 15 |
| 2026-12-16 | A late payment books the place if still free, else is flagged to staff | Refunds are never automatic |
| 2026-12-16 | Razorpay is given no patient name or phone; we send the link ourselves | Less data shared, one channel |
| 2026-12-16 | Only ids and amounts from Razorpay webhooks are saved | They contain the payer's phone and email, which we do not need |
| 2026-12-16 | A refund whose outcome is unknown stays pending | Asking again could refund twice |
| 2026-12-16 | Platform screens read through database functions that return counts and statuses only | A platform admin still cannot read patient data |
| 2026-12-16 | Reports count visits by the visit's day and money by the day it moved, in India time | Matches the day's cash |
| 2026-12-16 | No-show rate is no-shows out of completed plus no-shows | Cancelled and future visits would dilute it |
| 2026-12-16 | An invoice can be paid or withdrawn once, and a period invoiced once | A simple, trustworthy record |
| 2026-12-16 | Stall and failure alerts stay with Sentry, which emails us | Meets the email alert without a new service |
| 2026-12-16 | Two-step sign-in is enforced by the database before every request, not only by screens | A stolen password cannot be used against the API |
| 2026-12-16 | Every page is rendered per request | Needed for a nonce in the content security policy; pages were nearly all dynamic already |
| 2026-12-16 | Inline styles are allowed by the policy; inline scripts are not | UI components set style attributes |
| 2026-12-16 | A privacy request covers the phone number, is due in 30 days, and only the owner acts on it | Family members share a number; the period is ours to confirm |
| 2026-12-16 | Erasure removes names, number and chats but keeps appointments and payments | The clinic's accounts need them |
| 2026-12-16 | Sending is paused with `SENDING_PAUSED=true` | Simple switch for after a restore |
| 2026-12-16 | Referrer policy changed from `no-referrer` to `same-origin` | The old one broke our own form posts, including the Phase 4 manual WhatsApp connect |

## Redesign: reference layout on every screen (approved)
The approved dashboard is now the home screen, on real data, and every dashboard and platform screen uses its shell, colours and surfaces, light and dark. The former home screen is at `/today`. The `/dev/dashboard` preview and its sample data are removed.

Decisions:
- Live screens show only stored data. The preview's room cards are replaced by no-shows and "Doctors today"; reason, notes and room are absent from the appointment panel.
- Calendar colour follows the service, since there is no visit type.
- Weekly figures compare whole weeks, so early in a week they read low.
- Product name "Clinic bookings" and a calendar mark until a name is chosen. Photos are labelled placeholders.
- Older screens took the look through shared styles; their layouts are unchanged.

Still your call:
- **Reason and notes:** CLAUDE.md says never to ask for or store symptoms or diagnosis, and free-text fields invite both.
- **Rooms:** the PRD lists them as out of scope; they need new tables.

To check: `npm run demo:data`, `npm run dev`, sign in as `owner@demo.example.test` (password in `scripts/demo-data.mjs`).

## Restyle: solid look, and the lag
The owner found the app laggy and the theme unprofessional, and chose solid panels with the navy sidebar. Blur, background shapes, the welcome banner and photo placeholders are gone; figures and calendar are more compact; the calendar starts at the first booked hour. This replaces the glass finish and photo notes above.

Lag: measured on this computer, a page took 0.5 to 1.0 s on `npm run dev` and 0.07 to 0.3 s on `npm run build` then `npm start`. Judge speed on the built app.

## To confirm with you
1. **Razorpay:** Razorpay says Technology Partners must use OAuth rather than collect merchants' keys. Plan: pasted keys (encrypted) for the pilot, apply for partner OAuth before wider rollout.
2. **Marketing messages:** Meta says new accounts cannot send them through the Cloud API from 13 April 2027, and none can from 13 October 2027. Broadcasts must move to Meta's Marketing Messages API before then. Not built in Phase 7: it needs a real account to test. When?
3. **Email:** no SMTP provider means no self-service password reset. Add one later?
4. **Git host and CI:** GitHub and GitHub Actions?
5. **Point-in-time recovery** ($100/month) at launch?

## Start now (long lead times, your side)
- [ ] Registered business and its documents
- [ ] Meta developer app, **business verification**, then App Review (two screen recordings, needs the working app from Phase 4)
- [ ] Domain name
- [ ] Supabase Pro (two projects), Vercel Pro, Sentry accounts
- [ ] Razorpay Technology Partner enquiry
- [ ] Lawyer for DPDP, clinic agreement, privacy notice
- [x] Docker Desktop on this machine (program and data on E:)

## Not verified yet
| Item | Check by |
|---|---|
| Meta India rate card (the broadcast estimate uses a third-party figure, about ₹1.01 each) | Before a clinic relies on it |
| Template button taps report the original message as documented | First real connection |
| Meta's rules on line breaks and spaces in template values (we remove them) | First real template send |
| Sentry cron monitor and alerts with a real project | When the Sentry project exists |
| DPDP Rules text: children, retention, exemptions; CERT-In 6 hours | Before Phase 8, with lawyer |
| Whether WhatsApp's healthcare restriction affects booking messages | First real template approval |
| Booking form accepted and published by Meta (layout version 7.3, data API 3.0, size limits) | First real connection |
| Embedded Signup end to end, including number registration | First real connection |
| Supabase restore-to-new-project steps | Phase 8 drill |
| Razorpay links, webhooks and refunds with test keys; the `rzp_test_` key prefix we require | Before a clinic connects |
| WhatsApp usernames status in India (messages without a phone number are handled) | First real connection |

## Blockers
None. Sentry has no project yet, so it sends nothing until a DSN is set; its alerts are set up in Phase 5.

## Official sources used
- WhatsApp: [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview), [business-scoped user IDs](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids/), [error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes), [messaging policy](https://whatsappbusiness.com/policy/)
- Supabase: [queues](https://supabase.com/docs/guides/queues/api), [cron](https://supabase.com/docs/guides/cron), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [table exposure change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), [backups](https://supabase.com/docs/guides/platform/backups), [pricing](https://supabase.com/pricing)
- [Vercel pricing](https://vercel.com/pricing), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Next.js 16 upgrade](https://nextjs.org/docs/app/guides/upgrading/version-16), [Sentry pricing](https://sentry.io/pricing/)
- [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test/), [Razorpay partners](https://razorpay.com/docs/partners/technology-partners)
