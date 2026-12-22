# Tech stack

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

Versions checked 2026-12-16 against the npm registry. Exact versions are pinned in `package.json` in Phase 1.

| Area | Choice | Why |
|---|---|---|
| App | Next.js 16.5 (App Router), React 19.3 | One codebase for dashboard, API, webhooks |
| Language | TypeScript **6.x**, not 7 | TypeScript 7 is out, but `typescript-eslint` supports only `<6.1` |
| UI | Tailwind 4.3, shadcn/ui | Requested; components live in our repo |
| Data | Supabase Postgres, Auth, RLS; `@supabase/ssr` 0.12, `supabase-js` 2.x | Requested |
| Queries | supabase-js with generated types; multi-step writes as SQL functions | No ORM; atomic where it matters |
| Validation | Zod 4 | One schema for forms, actions, webhooks |
| Time | date-fns 4 | Asia/Kolkata display |
| Jobs | Supabase Queues (pgmq) and Cron | No Redis or worker |
| Errors | Sentry (`@sentry/nextjs` 11) | Requested; also job-stall alerts |
| Tests | Vitest 5, Playwright 1.66, SQL tests for RLS | Vitest 5 needs Node 22.12+ |
| Payments | Razorpay 2.9 SDK | Requested |
| WhatsApp | Plain `fetch` to Graph API v27.0 | A thin client is easier to maintain than an unofficial SDK |

## Choices worth knowing
- **Token encryption is in the app** (AES-256-GCM, key in a Vercel env var), not Supabase Vault. A database dump alone cannot decrypt, and restoring to a new project needs no key copy.
- **New Supabase API keys** (publishable and secret). Legacy `anon` and `service_role` keys are being retired in early 2027.
- **Explicit grants in every migration.** Supabase no longer exposes new public tables to the Data API by default.
- **Staff accounts use invite links** that the owner or admin copies and shares. Supabase's built-in email only reaches project team members, so emailed invites and self-service password reset would need an SMTP provider. That is a new service and needs your approval.

## Monthly cost estimate
Assumes ₹90 per US dollar (my assumption). Excludes GST or other tax on the bills.

### Platform (you pay)
| Item | Pilot (1–5 clinics) | Year one (~100 clinics) |
|---|---|---|
| Supabase Pro (includes production Micro compute) | $25 | $25 |
| Production compute upgrade (Medium, $60, less $10 credit) | $0 | $50 |
| Second project for testing (Micro) | $10 | $10 |
| Vercel Pro, 1 seat, plus usage above the included $20 | $20 | $20–60 |
| Sentry (Developer free, then Team) | $0 | $26–29 |
| Domain | ~$1 | ~$1 |
| **Total** | **~$56 (₹5,000)** | **~$132–175 (₹12,000–16,000)** |

Optional: point-in-time recovery adds $100 per month. Recommended once clinics depend on the system.

Vercel's terms limit the free Hobby plan to non-commercial use, so Pro is needed before the first paying clinic.

### WhatsApp (each clinic pays Meta)
Meta charges per delivered message. Since 1 October 2026, utility templates inside the 24-hour window are billed, and service (free-form) messages are free only for the first 1,000 per number per month.

**Rates below come from third-party pages, not Meta's rate card, which I could not read. Check the rate card in WhatsApp Manager before quoting clinics.** Utility and service about ₹0.115, marketing about ₹0.86, plus 18% GST.

| Per appointment (estimate) | Messages |
|---|---|
| Booking chat (Flow) | ~3 service |
| Booking chat (buttons/lists fallback) | ~7 service |
| Reminders 24 h and 2 h | 2 utility |

A clinic with 2,600 appointments a month (100 a day) sends about 13,000 messages with Flows: roughly **₹1,600 per month** with GST. Without Flows it is about ₹3,000. A small clinic with 25 a day pays roughly ₹300–700.

Cost rules built into the design: send free-form inside the window, use Flows where possible, never send a message only to acknowledge, and let each clinic turn the 2-hour reminder off.

### Payments
Razorpay's published domestic fee is 2% plus GST per successful payment, charged to the clinic.
