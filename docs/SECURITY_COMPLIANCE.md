# Security and compliance

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

This is an engineering design, not legal advice. **Have a lawyer review it before launch.** The official DPDP Rules text could not be fetched (government sites refused), so DPDP points below come from secondary summaries and are marked *verify*.

## Security controls
| Area | Control |
|---|---|
| Tenancy | RLS on all tables, composite tenant keys, cross-tenant tests for each table and role |
| Auth | Supabase Auth; server checks with `getClaims()`, never `getSession()`; invite only; MFA (authenticator app) required for super admin, offered to owners |
| Secret key | Server only, one module, lint rule against other imports |
| Third-party tokens | AES-256-GCM, versioned key in env var; secret tables have no client access |
| Webhooks | Constant-time signature check on raw body; Flow tokens signed and expiring |
| Input | Zod everywhere; CSV export escapes cells starting with `= + - @` |
| Web | Secure cookies, CSP, HSTS, origin checks on actions |
| Logs | Phone numbers masked; no message bodies; Sentry `sendDefaultPii` off and scrubbing on; no session replay |
| Audit | Sign-ins by admins, staff changes, exports, merges, refunds, settings, consent and data requests, suspensions |
| Simulator | Excluded from production |
| Dependencies | Lockfile, `npm audit` in checks |

## DPDP
**Roles (verify):** the clinic is the Data Fiduciary for its patients; the platform is its Data Processor. A written processing agreement with each clinic is required. For staff accounts and clinic billing, the platform is the Fiduciary.

**Dates (verify):** Rules notified November 2025; most duties apply from about **13 May 2027**. We build them from the start.

| Duty | Design |
|---|---|
| Notice | Short notice in the chosen language on first contact, link to full page; version stored |
| Consent | Separate utility and marketing consents with time, source, notice version, evidence; withdrawal by STOP or staff, as easy as giving it |
| Walk-in and phone | Staff record verbal or written opt-in before any WhatsApp message is sent |
| Children (verify) | For under-18s, the adult declares they are parent or guardian; recorded; staff can verify at the visit. No marketing to children. A healthcare exemption may apply; get legal advice. A self-declaration may not count as "verifiable" consent |
| Access, correction, deletion, grievance | Request by WhatsApp ("Talk to staff") or at the desk; tracked with due date; export and erase tools. Set a published response time |
| Deletion | Anonymise name and phone, delete chats; keep appointment and payment rows without identity where law requires |
| Breach (verify) | Tell the Board and affected people without delay; detailed report to the Board within 72 hours |
| Security safeguards | Controls above |
| Data location | Database and functions in Mumbai. Meta, Sentry, Razorpay and Vercel may process some data elsewhere; say so in the notice |
| Data minimisation | Name, phone or WhatsApp ID, optional birth year, relation, appointments. No health details, no free-text reason for visit |

A doctor's speciality plus a patient name can still reveal health information. Treat all patient data as sensitive.

## Retention (proposed, verify)
| Data | Keep |
|---|---|
| Processing and access logs, webhook metadata, audit log | At least 1 year (Rules 6 and 8, verify) |
| Chat messages | 1 year |
| Full status-webhook payloads | 30 days, then metadata only |
| Appointments and patients | While the clinic is active and the patient visits; anonymise after 3 years without activity |
| Payments | 8 years (tax records; confirm with an accountant) |
| Consent records | Life of the account plus 3 years |
| Clinic leaving | Export, then delete after 90 days |
| Backups | 7 days; erased data ages out. Re-apply erasures after any restore |

A daily job deletes chats after 1 year, empties webhook bodies after 30 days and deletes their records after a year. Patients, appointments, payments, consents and the audit log are not deleted automatically.

## Breach process
1. Contain: revoke keys and tokens, suspend accounts.
2. Record the time you became aware. **CERT-In expects cyber incidents within 6 hours** (from my background knowledge; verify).
3. Notify affected clinics at once (contract: within 24 hours).
4. With the clinics: notify the Board and patients; detailed report within 72 hours.
5. Fix, write up, test the fix.

Before launch: name an incident owner and a public grievance contact.

## WhatsApp policy
Opt-in before contact; clear human escalation; no telemedicine or health-data requests; keep the business profile accurate. Healthcare restriction is a known grey area (see WHATSAPP_FLOWS.md).
