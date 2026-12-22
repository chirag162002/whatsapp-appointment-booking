# Deployment

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## Environments
| | Local | Test | Production |
|---|---|---|---|
| App | `npm run dev` | Vercel preview from `main` | Vercel production from `release` |
| Database | Local Supabase (Docker) | Supabase test project | Supabase production project |
| WhatsApp | Simulator | Simulator or Meta test number | Real |
| Razorpay | Test keys | Test keys | Clinic live keys |

Both Supabase projects are in `ap-south-1`. Vercel functions run in `bom1` (`vercel.json`: `{"regions":["bom1"]}`). Production data is never copied to test.

## Environment variables
| Name | Secret | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | no | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | no | Client key |
| `SUPABASE_SECRET_KEY` | yes | Webhooks, jobs, platform |
| `APP_URL` | no | Links and callbacks |
| `ENCRYPTION_KEYS` | yes | Versioned AES keys |
| `JOBS_SECRET` | yes | Cron to job runner (also stored in Supabase Vault for Cron) |
| `FLOW_TOKEN_SECRET` | yes | Signs Flow tokens |
| `META_APP_ID`, `NEXT_PUBLIC_META_APP_ID`, `NEXT_PUBLIC_META_CONFIG_ID` | no | Embedded Signup |
| `META_APP_SECRET` | yes | Signature check, token exchange |
| `META_VERIFY_TOKEN` | yes | Webhook setup |
| `META_GRAPH_VERSION` | no | `v27.0` |
| `FLOW_PRIVATE_KEY`, `FLOW_PRIVATE_KEY_PASSPHRASE` | yes | Flow decryption |
| `WHATSAPP_MODE` | no | `simulator` or `meta`; build fails if production uses simulator |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT` | no | Error reporting |
| `SENTRY_AUTH_TOKEN` | yes | Source map upload |
| `SUPABASE_DB_URL` | yes | Local tests only |

| `SENDING_PAUSED` | no | `true` holds all outgoing messages |

## First setup of a cloud project
- Authentication settings: turn **off** new sign-ups, set minimum password length 10, and check that authenticator-app (TOTP) factors are enabled.
- After the migrations, confirm that a password-only session of a user with two-step sign-in gets `MFA_REQUIRED` from the API.
- Lost authenticator: check who is asking, then `npm run admin:reset-mfa -- <email>`.
- Create the first platform admin: `npm run admin:create -- <email>` with that project's values in `.env.local`.

Razorpay keys are per clinic, stored encrypted in the database. `.env.example` lists names only.

## WhatsApp setup (each cloud project)
1. Set the variables above. Locally `npm run env:local` makes the secrets; in the cloud make new ones.
2. So Cron can call the job runner, run once in the SQL editor:
   ```sql
   select vault.create_secret('https://your-app.example', 'app_url');
   select vault.create_secret('the same value as JOBS_SECRET', 'jobs_secret');
   ```
   Without these, messages are only handled right after a webhook or a staff action: reminders, retries and monitoring never run.
Embedded Signup needs a Facebook Login for Business configuration set to **v4**; its ID is `NEXT_PUBLIC_META_CONFIG_ID`.

3. In the Meta app, set the webhook to `<APP_URL>/api/webhooks/whatsapp` with `META_VERIFY_TOKEN`, and subscribe to `messages` and `message_template_status_update`.
4. Optional booking form: create a 2048-bit key and set it as `FLOW_PRIVATE_KEY`, then connect (or reconnect) the number.
   ```powershell
   openssl genrsa -aes256 -out flow.pem 2048
   ```

## Release
1. Merge to `main`: checks run, test migration is applied with `supabase db push`, preview deploys.
2. Verify on test.
3. Take note of the latest production backup, apply migrations to production, then move `release` forward.
4. Check `/api/health`, the health screen and Sentry.

The git host and CI are not chosen yet. If you use GitHub, checks run in GitHub Actions; that needs your approval as a service.

## Migrations
Forward only and backward compatible: add first, switch code, remove in a later release. So the previous app version still runs on the new schema.

## Rollback
- **App:** Vercel Instant Rollback to the last good deployment. Environment variables do not roll back.
- **Database:** write a new corrective migration. Restore from backup only for data loss.

## Backups and restore
- Supabase Pro keeps daily backups for 7 days. Worst case loses up to 24 hours. Point-in-time recovery ($100/month) reduces this to minutes.
- **Restore drill before launch, then quarterly:** restore the latest backup into a new project, check row counts and a sample booking, confirm tokens decrypt, confirm cron and queues are set up, record the time taken. Never test a restore over production.
- After a real restore: re-apply erasure requests, reconcile Razorpay payments, check for unsent or duplicate reminders before turning sends on (set `SENDING_PAUSED=true` and redeploy before restoring).
- Keep `ENCRYPTION_KEYS` in a password manager. Losing it means every clinic must reconnect WhatsApp and Razorpay.

## Alerts (by email, through Sentry)
| Alert | Trigger |
|---|---|
| Jobs stalled | Cron monitor misses a check-in, or oldest queued item over 5 minutes |
| Send failures | More than 5% failed in 15 minutes (minimum 20 sends) |
| Unprocessed webhooks | Any older than 5 minutes |
| Account problem | Token invalid, payment issue, quality drop, template paused |
| Site down | Uptime monitor on `/api/health` (503 when the database is unreachable or jobs are over 5 minutes behind) |

## Local setup needs
Node 22.12+, Git, Docker Desktop (for local Supabase).

## Realtime
In each Supabase project, open Realtime settings and turn **Allow public access** off, so only the private, permission-checked channels work.
