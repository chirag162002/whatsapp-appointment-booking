# Product requirements

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## Product
Appointment booking for doctor-led clinics in India. Patients book on the clinic's own WhatsApp number. Staff run the day from a web dashboard.

**Targets:** pilot of 1–5 clinics, about 100 clinics in year one, up to about 100 appointments per clinic per day.

**Business model:** the clinic pays Meta for messages directly and pays the platform a subscription (manual invoices at first). Patient fees go to the clinic's own Razorpay account.

## Roles

| Role | Can do | Cannot do |
|---|---|---|
| Super admin | Clinics, plans, invoices, usage, template status, health, suspend | Read patient records or chats |
| Clinic owner | Everything inside own clinic | See other clinics |
| Receptionist | Bookings, queue, patients, inbox, payments at desk; optionally limited to branches | Staff, billing, settings, refunds (unless granted), CSV export (unless granted) |
| Doctor | Own schedule view, own queue, own patients' visit history, mark visit status | Other doctors' data, settings |
| Patient | WhatsApp only | Dashboard |

Permissions beyond the role are two switches on a membership: `can_refund`, `can_export`.

## User stories and acceptance criteria

### Patient
| ID | Story | Acceptance criteria |
|---|---|---|
| P1 | Book | Choose branch (skipped if one), doctor (skipped if one), date, slot; confirm. The slot is held 5 minutes while confirming. Two people can never get the same place. Confirmation shows date, time or token, doctor, branch, address, fee. |
| P2 | Reschedule | Only future appointments, before the clinic's cutoff. The old place is released only when the new one is confirmed. |
| P3 | Cancel | One confirmation tap. Place is free immediately. After the cutoff, offer a human. |
| P4 | View upcoming | Lists all future appointments for every family member on the number. |
| P5 | Family | Add a member with name, age group and relation. A child needs a guardian confirmation recorded. |
| P6 | Language | Asked on first contact, changeable by sending "language" / "भाषा". All bot text and templates exist in en and hi. |
| P7 | Alerts | Confirmation, reminders 24 h and 2 h before, delay and cancellation alerts. Each reminder is sent at most once. A rescheduled or cancelled appointment gets no stale reminder. |
| P8 | Clinic info | Address, map link, timings, fees. |
| P9 | Human | "Talk to staff" is available on the menu and by keyword. Bot stops until staff hand back or 24 h of silence. |
| P10 | Opt out | "STOP" stops all business-initiated messages at once and is confirmed once. "START" restores utility messages only. |

### Clinic staff
| ID | Story | Acceptance criteria |
|---|---|---|
| C1 | Onboard | Owner adds clinic, branches, doctors, services, fees, and connects WhatsApp. A checklist shows what is missing. Booking is off until the checklist passes. |
| C2 | Schedules | Weekly hours with breaks, per doctor and branch; leave and holidays; slot length, buffer, capacity; slot mode or token mode. Changes that affect booked appointments list them before saving. |
| C3 | Calendar | Day and week views by doctor and branch. |
| C4 | Live queue | Check in, call to doctor, complete, no-show. Updates appear on other screens within 5 seconds. |
| C5 | Walk-in / phone | A booking in under 30 seconds for a known patient. Works when WhatsApp is down. |
| C6 | Patients | Search by name or phone, visit history, merge duplicates (owner or receptionist, logged), CSV export (permission). |
| C7 | Inbox | All chats, unread and needs-human filters, take over, hand back. Free text only inside the 24 h window; otherwise pick a template. |
| C8 | Payments | Record cash/UPI at desk, send payment link, receipts, full or partial refund (permission). |
| C9 | Follow-ups and broadcasts | Schedule a follow-up reminder for a patient. Broadcast only to marketing opt-ins, with recipient count and cost estimate before sending. |
| C10 | Reports | Bookings, no-show rate, revenue, source, busiest hours, by date range, branch, doctor. |
| C11 | Staff and audit | Invite, change role, deactivate. Audit log of sensitive actions. Notification settings. |
| C12 | Mobile | Queue, calendar (day), booking and inbox usable at 360 px width. |

### Platform admin
| ID | Story | Acceptance criteria |
|---|---|---|
| A1 | Clinics | Create, view, suspend, reactivate. Suspended: bot replies that booking is unavailable, dashboard is read-only, no business-initiated messages. |
| A2 | Plans and invoices | Plans, clinic subscription, invoices marked paid by hand. |
| A3 | Usage | Messages per clinic by category and estimated Meta cost. |
| A4 | Health | Template and number status, queue depth, failed messages, last job run. Alerts by email when jobs stall or failures rise. |

## Out of scope
Telemedicine, medical advice, symptoms, records, prescriptions, lab reports, patient web or mobile app, voice calls, chairs/rooms/machine resources, shared platform WhatsApp number, platform collecting patient money, automatic subscription billing, insurance, inventory, pharmacy, GST invoicing for clinics, languages other than English and Hindi, AI chatbot.

## Success measures for the pilot
- No double booking and no duplicate reminder.
- A median booking takes under 2 minutes and few messages.
- Reception can run a full day during a WhatsApp outage.
