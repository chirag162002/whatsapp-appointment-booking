# Security and compliance (single clinic)

Checked 22 December 2026. This is an engineering review, not legal advice or an outside penetration test.

## What protects the data
| Area | Control |
|---|---|
| Access | One invited login, password of 10 characters or more, public sign-up off. Checked: every table has row-level security; signed-out visitors can call only the two functions the public pages and request guard need |
| Secrets | Server only. WhatsApp token encrypted (AES-256-GCM). Nothing secret in Git |
| WhatsApp | Signature checked on the raw body; event saved, then processed once |
| Browser | CSP with nonce, HSTS, no framing, no camera, microphone, location or payment access; origin checks on form posts |
| Patient words | Typed chat text is removed once answered (real mode); files are never downloaded |
| Logs | Phone numbers, emails and invite tokens masked before Sentry |
| Abuse | Reply limit per chat per hour; at most 6 upcoming bookings per number |
| Emergencies | Chat says it is automated and sends emergencies to 112 |
| Dependencies | `npm audit --omit=dev`: 0 known vulnerabilities on the check date |

## Patient rights
- Public pages: `/c/{clinic}/privacy` and `/c/{clinic}/terms`, English and Hindi. The contact shown is set under Settings, Clinic.
- On a patient's page the owner can download or erase everything held for that phone number. Both are recorded in the audit log.
- STOP ends messages. Published response time: 30 days.
- Chats are deleted after a year, webhook bodies after 30 days. Appointment records are kept until erased on request.

## Known gaps
- No two-step sign-in. It was removed with the simplification; the database part remains.
- Sessions do not expire on idle: sign out on a shared computer.
- Login throttling is Supabase's own.
- No independent security test. No load test or restore drill yet.
- The CSP allows inline styles.

## Law (verify with a lawyer)
From secondary sources; the official Gazette text could not be fetched.
- DPDP Rules 2025 duties apply from about **13 May 2027**: notice, consent, security safeguards, one-year logs, breach intimation (patients and Board without delay, detailed report within 72 hours), published contact, grievance reply within 90 days.
- Clinics have a limited exemption from parental consent when processing a child's data for health care. The app still asks a guardian to agree.
- CERT-In: report cyber incidents within **6 hours**.
- The clinic is the Data Fiduciary; you are its Data Processor and need a written agreement.
- [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/): opt-in, honour opt-out, a clear way to reach a person, contact details on the business profile, no health information where law requires stricter systems.

## If there is a breach
1. Revoke the WhatsApp token and keys; set `SENDING_PAUSED=true`.
2. Note the time you found out. Report to CERT-In within 6 hours.
3. Tell the clinic at once; with it, tell patients and the Data Protection Board; full report within 72 hours.
