# Clinic booking (India)

One clinic. Patients book on WhatsApp; the clinic uses a small web dashboard. Keep it simple: no new screens or features unless asked.
The database still has its multi-clinic tables and rules; leave them.
Specs live in `docs/`. Start each session with `docs/PROGRESS.md`.

## Workflow
- One phase at a time. After each: run tests, update `docs/PROGRESS.md` and changed docs, commit, explain how to verify, wait.
- Ask before decisions that are costly to reverse. Otherwise choose and record why in PROGRESS.md.
- Check current official docs for WhatsApp, Supabase, Vercel and libraries. Do not rely on memory.
- No new services or paid add-ons without approval.

## Stack
Next.js 16 (App Router, `proxy.ts`), TypeScript 6, Tailwind 4, shadcn/ui, Supabase (Mumbai), Vercel (`bom1`), Meta Cloud API, Sentry, Vitest, Playwright. Node 22.12+, npm.

## Commands
- `npm run dev` app, `npx supabase start` local database (needs Docker)
- `npm run env:local` write `.env.local`, `npm run clinic:setup -- <email> "<name>" <phone>` create the clinic and its login
- `npm run lint`, `npm run typecheck`
- `npm test` unit and database tests, `npm run test:e2e` Playwright
- `npx supabase db reset` rebuild from migrations and seed
- `npm run db:types` regenerate `src/lib/db/types.ts`

## Layout
- `src/app` routes (`(dashboard)`, `api`)
- `src/features/<name>` business logic, one folder per feature
- `src/lib` shared clients (db, crypto, time)
- `supabase/migrations`, `supabase/seed.sql`, `supabase/tests`
- `tests/e2e`, `messages/en.json`, `messages/hi.json`

## Hard rules
- Every tenant table has `clinic_id`, RLS on, explicit grants, and a cross-tenant test.
- Double booking is prevented by database constraints, never only by app code.
- The secret Supabase key is used only in webhooks, jobs and setup (`src/lib/db/admin.ts`; lint enforces it).
- Verify webhook signatures on the raw body. Save the event before processing. Process once.
- Outside the 24-hour window send approved templates only. Marketing needs its own opt-in.
- Never ask for or store symptoms, diagnosis, reports or prescriptions. Do not download patient media.
- Store UTC (`timestamptz`), show Asia/Kolkata.
- Money in integer paise.
- No secrets in code or logs. Encrypt third-party tokens. Mask phone numbers in logs and Sentry.
- Applied migrations are never edited; add a new one.

## Style
Small readable functions. Validate all input with Zod. No abstraction until used twice. Comments explain why.
