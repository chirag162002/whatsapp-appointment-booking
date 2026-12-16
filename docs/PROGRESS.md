# Progress

**Next step:** you verify Phase 2. Then Phase 3 (dashboard booking and queue).

## Phases
- [x] **0 Docs** (approved 2026-12-16)
- [x] **1 Setup, login, clinics, roles** (built 2026-12-16): scaffold, lint and tests, local Supabase, tenancy tables and RLS, sign-in, invite and reset links, role guards, clinic create/suspend, staff, audit log, Sentry wiring

## Verify Phase 2
1. With Docker Desktop open: `npx supabase start`, `npm test` (70 tests), `npm run test:e2e` (6 tests).
2. `npm run dev`; sign in as a clinic owner and open **Setup**.
3. Add a branch, a service, a doctor, then weekly hours under **Schedules**.
4. Use **Check a date** to see the slots. Add leave for that day and see them disappear.
5. Add token-mode hours on another day and check that day shows one queue.

## Left open for Phase 3
- Turning off a doctor or branch does not yet list the bookings it affects (removing hours and adding leave do). Test these warnings with real bookings.
- Hours are changed by removing and adding them again.
- Reschedule and cancel functions, and patient consent, come with the booking screens.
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
| Meta India rate card (estimates use third-party figures) | Phase 4 |
| DPDP Rules text: children, retention, exemptions; CERT-In 6 hours | Before Phase 8, with lawyer |
| Whether WhatsApp's healthcare restriction affects booking messages | Phase 4, first template approval |
| Flow size limits and response-time limit; whether a newer Embedded Signup than v4 should be used | Phase 4 |
| Supabase restore-to-new-project steps | Phase 8 drill |
| Razorpay Payment Link field names | Phase 6 |
| WhatsApp usernames status in India | Phase 4 |

## Blockers
None. Sentry has no project yet, so it sends nothing until a DSN is set; its alerts are set up in Phase 5.

## Official sources used
- WhatsApp: [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview), [business-scoped user IDs](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids/), [error codes](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes), [messaging policy](https://whatsappbusiness.com/policy/)
- Supabase: [queues](https://supabase.com/docs/guides/queues/api), [cron](https://supabase.com/docs/guides/cron), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [table exposure change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), [backups](https://supabase.com/docs/guides/platform/backups), [pricing](https://supabase.com/pricing)
- [Vercel pricing](https://vercel.com/pricing), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Next.js 16 upgrade](https://nextjs.org/docs/app/guides/upgrading/version-16), [Sentry pricing](https://sentry.io/pricing/)
- [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test/), [Razorpay partners](https://razorpay.com/docs/partners/technology-partners)
