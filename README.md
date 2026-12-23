# WhatsApp Appointment Booking

Patients book, move or cancel clinic appointments in a WhatsApp chat, in English or Hindi. Staff run the day from a live web dashboard.

> **Status:** a working prototype. It runs locally with a built-in WhatsApp simulator. It is not deployed yet and has not been used with a real WhatsApp number. All names and data in the screenshots are made up.

![The Today screen, showing who has arrived and who is booked](docs/images/dashboard-today.png)

| Booking in English | Booking in Hindi | Reminder |
|---|---|---|
| ![Booking chat in English](docs/images/chat-english.png) | ![Booking chat in Hindi](docs/images/chat-hindi.png) | ![Reminder with reply buttons](docs/images/chat-reminder.png) |

## Features

**Patients, on WhatsApp**
- Book for themselves or family, and see only times that are free
- Reschedule or cancel
- Get confirmations and reminders, and opt out at any time

**Clinic staff, on the web**
- See new bookings without refreshing the page
- Mark patients as arrived, done or no-show, with undo
- Switch between day and week views
- Book for phone callers and walk-ins
- Set doctors, services, fees, hours and holidays
- Export or erase a patient's data

![The week view](docs/images/dashboard-week.png)

## How it works

```mermaid
flowchart LR
  P[Patient on WhatsApp] --> W[Webhook: check signature, save event]
  W --> DB[(PostgreSQL)]
  DB --> J[Job runner: decide reply, book, send]
  J --> DB
  J --> P
  DB -- live update --> S[Staff dashboard]
  S --> DB
```

- **No double booking.** A PostgreSQL exclusion constraint rejects overlapping bookings, even if two requests arrive together.
- **Reliable messages.** Each webhook is signature-checked and saved before it is processed, and repeat deliveries are ignored.
- **Data isolation.** Row-level security limits signed-in users to their own clinic's data.
- **Privacy.** Consent is recorded, WhatsApp tokens are encrypted, and the bot never asks for symptoms or reports.

## Tech stack

Next.js 16, React, TypeScript, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, Realtime), WhatsApp Cloud API, Zod, Sentry, Vitest, Playwright.

## Run it locally

You need Node.js 22.12 or later, and Docker running.

```bash
git clone https://github.com/chirag162002/whatsapp-appointment-booking.git
cd whatsapp-appointment-booking
npm install
npx supabase start     # local database
npm run env:local      # writes .env.local
npm run demo:data      # makes a demo clinic
npm run dev
```

Open http://127.0.0.1:3000 and sign in with the demo login from [`scripts/demo-data.mjs`](scripts/demo-data.mjs). To chat as a patient, open http://127.0.0.1:3000/dev/simulator and send "Hi".

## Tests

```bash
npm test               # unit and database tests (needs the local database)
npx playwright install chromium
npm run test:e2e       # browser tests, desktop and phone sizes
npm run lint
npm run typecheck
```

## Project structure

| Folder | Contents |
|---|---|
| `src/app` | Pages and API routes |
| `src/features` | Business logic, one folder per feature |
| `src/lib` | Shared code: database, encryption, time |
| `supabase` | Migrations, seed data and database tests |
| `messages` | Chat text in English and Hindi |
| `tests/e2e` | Browser tests |
| `docs` | Architecture, database, security and progress notes |

## Next steps

- Connect a real WhatsApp number and get message templates approved
- Deploy a live demo
- Load testing and a backup restore drill

Built with [Claude Code](https://claude.com/claude-code) as an AI coding assistant. Suggestions are welcome: please open an issue.
