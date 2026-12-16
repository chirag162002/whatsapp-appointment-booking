# Dashboard screens

Look and component rules: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). Style page: `/dev/design` (not in production).

## States every screen has
- **Loading:** skeletons. **Empty:** one line and the next action. **Error:** what failed, Retry.
- **No permission:** "Ask your clinic owner." **Suspended:** banner, actions disabled.
- **Offline:** banner; data is marked stale.
- Global banners: WhatsApp disconnected, payment method or quality problem, failed messages count.

Roles: O owner, R receptionist, D doctor, A super admin. Mobile (M) screens work at 360 px.

## Public
| Screen | Path | Extra states |
|---|---|---|
| Sign in | `/login` | Wrong password, deactivated |
| Accept invite / set password | `/invite` | Link expired or used |
| Privacy notice | `/c/{clinic}/privacy` | en/hi |

## Clinic
| Screen | Path | Roles | Contents and specific states |
|---|---|---|---|
| Dashboard | `/` | O R D | Welcome, patients asking for staff, four weekly figures (revenue hidden from doctors), day/week/month calendar, selected appointment (side panel, slides over under 1200px), patient list (today, follow-ups, at risk), revenue trend, doctors today |
| Today | `/today` | O R D | Now serving, waiting, next up, done; counts; each doctor's delay; patients asking for staff; one-click moves with undo. Empty: nothing booked |
| Live queue (M) | `/queue` | O R D | Columns: booked, checked in, with doctor, completed, no-show; one-tap moves; announce delay. Stale data warning if live updates drop |
| Calendar (M day) | `/calendar` | O R D | Day/week, doctor and branch filters; leave and holidays shaded |
| New booking (M) | `/book` | O R | Patient search or new, doctor, date, slot, walk-in toggle. "Slot just taken", session full |
| Appointment | `/appointments/{id}` | O R D | Details, history, payments, reschedule, cancel |
| Patients (M) | `/patients` | O R D | Search, export. No results |
| Patient | `/patients/{id}` | O R D | Family, visits, consents, follow-ups, data requests |
| Merge duplicates | `/patients/merge` | O R | Side by side, preview, confirm; cannot be undone |
| Inbox (M) | `/inbox` | O R | Unread and needs-human filters; window countdown; take over, hand back. Window closed: template picker only. Opted out |
| Failed messages | `/messages/failed` | O R | Reason, Retry, mark handled. Outcome unknown |
| Payments | `/payments`, `/payments/{id}` | O R | Filters, refund, mark handled; receipt to print. Desk payment and link are on the appointment page |
| Broadcasts | `/broadcasts` | O | Draft, audience count, cost estimate, send, progress. No opt-ins |
| Follow-ups | `/follow-ups` | O R D | Due list, status |
| Reports | `/reports` | O | Bookings, no-shows, money received and refunded, source, busiest hours, by doctor; date, branch and doctor filters; CSV |
| Onboarding | `/onboarding` | O | Checklist with progress |
| Branches, Doctors, Services | `/settings/...` | O | List and edit; deactivate, not delete |
| Schedules | `/settings/schedules` | O | Weekly grid, breaks, mode, slot length, buffer, capacity, leave, holidays. Affected-appointments warning |
| WhatsApp | `/settings/whatsapp` | O | Connect, number status, quality, limit, template statuses |
| Payments setup | `/settings/payments` | O | Keys (write only), webhook URL, test/live badge, pay mode |
| Staff | `/settings/staff` | O | Invite link, roles, permissions. Last owner cannot be removed |
| Notifications | `/settings/notifications` | O | Reminder switches, cancel cutoff, alert contacts |
| Two-step sign-in | `/mfa` | All | Set up, enter code, turn off (not platform admins) |
| Audit log | `/settings/audit` | O | Filter by person, action, date |
| Privacy requests | `/settings/privacy` | O | Queue with due dates |

## Platform
| Screen | Path | Contents |
|---|---|---|
| Clinics | `/platform` | Status, plan, last activity; create, suspend, reactivate |
| Clinic detail | `/platform/clinics/{id}` | Connection, template status, usage and cost; no patient data |
| Plans and invoices | `/platform/billing` | Plans, invoices, mark paid, overdue |
| Usage | `/platform/usage` | Messages by category and estimated cost, per clinic, per month |
| Health | `/platform/health` | Queue depth, oldest job, last cron runs, failure rate |

## Non-production
`/dev/simulator`: chat, fake contacts, fast-forward reminders, force errors and statuses.
