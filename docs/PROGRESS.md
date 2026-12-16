# Progress

**Next step:** you verify Phase 4. Then Phase 5 (reminders and inbox).

## Phases
- [x] **0 Docs** (approved 2026-12-16)
- [x] **1 Setup, login, clinics, roles** (built 2026-12-16): scaffold, lint and tests, local Supabase, tenancy tables and RLS, sign-in, invite and reset links, role guards, clinic create/suspend, staff, audit log, Sentry wiring
- [x] **3 Dashboard booking and queue** (built 2026-12-16): patients and consent, phone and walk-in booking, reschedule, cancel, calendar, live queue, delay, merge, CSV export
- [x] **4 WhatsApp** (built 2026-12-16, tested with the simulator only): signed webhook, saved events, job runner and outbox, bot in English and Hindi, booking form, Embedded Signup and manual connect, utility templates, simulator, privacy page
- [ ] **5 Reminders and inbox**
- [ ] **6 Payments**
- [ ] **7 Reports and platform admin**
- [ ] **8 Launch**

## Verify Phase 4
1. `npx supabase start`, `npx supabase migration up`, `npm run env:local`, then restart `npm run dev` so it reads the new settings.
2. `npm test`, then `npm run test:e2e` (stop `npm run dev` first; both use port 3000).
3. Sign in as an owner or receptionist of a clinic that has finished **Setup**, and open `/dev/simulator`.
4. Say `Hi`, choose a language, agree, and book. The appointment appears in **Calendar**.
5. In the chat: **My appointments**, reschedule, then cancel. Try `menu`, `भाषा`, `STOP`, `START`.
6. Say `human`. **Today** shows the patient under **Patients asking for staff**; press **Hand back**.
7. **WhatsApp** in the menu shows the connected (simulator) number.

## Left open
- **Nothing has run against real Meta.** Sending, Embedded Signup, template approval and the booking form are built to Meta's docs and tested only in the simulator or with our own test messages.
- The simulator does not show the booking form; the form's steps are tested directly.
- Templates are submitted but not sent. Reminders, delay and cancel messages, and their buttons, are Phase 5.
- Staff see only a waiting list for handovers. The inbox, replies and retry of failed sends are Phase 5.
- A number with an account problem is flagged on its WhatsApp page; pausing its sends and alerting the owner are Phase 5.
- Saved webhooks and messages are not trimmed yet (retention, Phase 8).
- The privacy notice is placeholder text until the lawyer reviews it.
- The cancel cutoff is 120 minutes for every clinic; there is no screen to change it.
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

## To confirm with you
1. **Razorpay:** Razorpay says Technology Partners must use OAuth rather than collect merchants' keys. Plan: pasted keys (encrypted) for the pilot, apply for partner OAuth before wider rollout.
2. **Email:** no SMTP provider means no self-service password reset. Add one later?
3. **Git host and CI:** GitHub and GitHub Actions?
4. **Point-in-time recovery** ($100/month) at launch?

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
| Meta India rate card (estimates use third-party figures) | Before Phase 5 broadcasts |
| DPDP Rules text: children, retention, exemptions; CERT-In 6 hours | Before Phase 8, with lawyer |
| Whether WhatsApp's healthcare restriction affects booking messages | First real template approval |
| Booking form accepted and published by Meta (layout version 7.3, data API 3.0, size limits) | First real connection |
| Embedded Signup end to end, including number registration | First real connection |
| Supabase restore-to-new-project steps | Phase 8 drill |
| Razorpay Payment Link field names | Phase 6 |
| WhatsApp usernames status in India (messages without a phone number are handled) | First real connection |

## Blockers
None. Sentry has no project yet, so it sends nothing until a DSN is set; its alerts are set up in Phase 5.

## Official sources used
- WhatsApp: [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview), [business-scoped user IDs](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids/), [error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes), [messaging policy](https://whatsappbusiness.com/policy/)
- Supabase: [queues](https://supabase.com/docs/guides/queues/api), [cron](https://supabase.com/docs/guides/cron), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [table exposure change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), [backups](https://supabase.com/docs/guides/platform/backups), [pricing](https://supabase.com/pricing)
- [Vercel pricing](https://vercel.com/pricing), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Next.js 16 upgrade](https://nextjs.org/docs/app/guides/upgrading/version-16), [Sentry pricing](https://sentry.io/pricing/)
- [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test/), [Razorpay partners](https://razorpay.com/docs/partners/technology-partners)
