# Database

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## Conventions
- `id uuid` primary key, `created_at`/`updated_at timestamptz`. All instants are UTC. Weekly hours are local `time` values read in the clinic's timezone.
- Tenant tables carry `clinic_id`. Child tables reference parents with composite keys `(parent_id, clinic_id)`, so a row can never point into another clinic.
- Money is integer paise. Status columns are Postgres enums.
- Extensions: `btree_gist`, `pg_cron`, `pg_net`.

## Tables

### Platform and access
| Table | Key columns |
|---|---|
| `clinics` | name, slug, status(active/suspended), timezone, booking settings (hold minutes, cancel cutoff, reminder switches, pay mode) |
| `branches` | clinic_id, name, address, map_url, phone, active |
| `profiles` | id = auth user, email, name |
| `memberships` | clinic_id, user_id, role(owner/receptionist/doctor), can_refund, can_export, branch_ids, active |
| `platform_admins` | user_id |
| `plans` | name (unique), price_paise, period(monthly/yearly), active |
| `subscriptions` | clinic_id (unique), plan_id, started_on |
| `invoices` | number, clinic_id, amount_paise, period_start, period_end, due_on, status(open/paid/void), paid_at. One per clinic and period start unless void |
| `audit_log` | clinic_id, actor, action, entity, entity_id, diff, at. Append only |

### Setup and schedule
| Table | Key columns |
|---|---|
| `doctors` | clinic_id, user_id (optional), display_name, speciality, active |
| `services` | clinic_id, name_en, name_hi, fee_paise, active |
| `doctor_services` | doctor_id, service_id, fee override |
| `doctor_branches` | doctor_id, branch_id |
| `schedules` | doctor_id, branch_id, weekday, start_time, end_time, mode(slot/token), slot_min, buffer_min, capacity, max_tokens. A break is a gap between two rows. No two rows for one doctor overlap |
| `time_off` | doctor_id (null = whole branch), branch_id, starts_at, ends_at, reason(leave/holiday) |
| `queue_sessions` | doctor_id, branch_id, date, starts_at, ends_at, max_tokens, last_token, delay_min |

### Patients and appointments
| Table | Key columns |
|---|---|
| `contacts` | clinic_id, wa_user_id (BSUID), phone, language, opted_out_at. At least one of wa_user_id or phone |
| `patients` | clinic_id, contact_id, name, birth_year (optional), is_minor, relation, merged_into |
| `consents` | clinic_id, contact_id, patient_id, purpose(utility/marketing/guardian), granted (false = withdrawn), at, source, notice_version, evidence (message id or staff id). Append only; the latest row wins |
| `appointments` | clinic_id, branch_id, doctor_id, service_id, patient_id, mode, start_at, end_at, block_end_at, seat, queue_session_id, token_no, status, source(whatsapp/walk_in/phone), hold_expires_at, fee_paise, rescheduled_from, delay_min |
| `appointment_events` | appointment_id, from_status, to_status, actor, at |
| `data_requests` | contact_id, type(access/correction/deletion/grievance), status(open/done/refused), due_at, created_by, handled_by. Written by `add_data_request`, `close_data_request`, `erase_contact`; `export_contact_data` reads |

`wa_user_id` matters: WhatsApp users with usernames can appear **without a phone number**. Patients are matched by `wa_user_id` first, then phone.

### Messaging
| Table | Key columns |
|---|---|
| `whatsapp_accounts` | clinic_id (unique), waba_id, phone_number_id (unique), display_phone, status, status_note, flow_id |
| `whatsapp_secrets` | clinic_id, token_ciphertext (carries the key version). No client access |
| `templates` | clinic_id, name, language, category, status, rejection_reason |
| `conversations` | clinic_id, contact_id (unique), mode(bot/human), state jsonb, last_inbound_at, unread |
| `messages` | conversation_id, direction(in/out), payload, body, dedupe_key (unique), wa_message_id (unique), status(received/queued/sending/sent/delivered/read/failed/unknown/cancelled), business_initiated, kind, appointment_id, broadcast_id, attempts, next_attempt_at, send_before, error_code, handled_at |
| `webhook_events` | provider, event_key, clinic_id, sender, payload, received_at, processed_at, locked_until, attempts, error. Unique (provider, event_key) |
| `notices` | clinic_id, contact_id, kind, appointment_id / follow_up_id / broadcast_id, dedupe_key (unique), done_at, problem, handled_at |
| `follow_ups` | clinic_id, patient_id, doctor_id, due_on, status(scheduled/sent/cancelled/skipped) |
| `broadcasts` | clinic_id, body, recipients, created_by |

Owners read the WhatsApp account, templates and broadcasts; owners and receptionists read chats and notices; doctors read their own follow-ups. Staff write only through SQL functions.

### Payments
| Table | Key columns |
|---|---|
| `razorpay_accounts` | clinic_id, public_id (used in webhook URL), key_id, mode |
| `razorpay_secrets` | one ciphertext holding key and webhook secrets. No client access |
| `payments` | appointment_id, method(online/cash/upi/card), amount_paise, status(created/paid/expired/cancelled/failed), razorpay_link_id, link_url, razorpay_payment_id, receipt_no (per clinic), attention |
| `refunds` | payment_id, amount_paise, status, razorpay_refund_id, requested_by |

## Double booking
```sql
alter table appointments add constraint no_double_booking
exclude using gist (
  doctor_id with =,
  seat      with =,
  tstzrange(start_at, block_end_at) with &&
) where (mode = 'slot' and status in ('held','booked','checked_in','with_doctor','completed'));
```
- Below, "`hold_slot()`" means `create_booking`, which also issues tokens.
- `seat` is 1..capacity, so capacity above 1 works under the same constraint.
- The constraint is per doctor across branches: a doctor cannot be in two places.
- `block_end_at` = end plus buffer.
- A constraint cannot look at the clock, so `hold_slot()` first expires stale holds in the range, then inserts into the lowest free seat. The cron job cleans the rest.
- `no_show` leaves the predicate, so a late arrival is re-checked on the way back.

Token mode: `take_token()` locks the `queue_sessions` row, checks active bookings `< max_tokens`, increments `last_token`. Unique `(queue_session_id, token_no)`. Numbers are not reused.

SQL functions: `available_slots`, `create_booking` (hold or book, slot or token), `confirm_appointment`, `reschedule_appointment`, `set_appointment_status`, `undo_appointment_status` (own last change, within a minute, never a cancellation), `set_delay`, `save_patient`, `record_consent`, `merge_patients`, `authorize_export`. For messaging: `claim_events`, `finish_event`, `claim_messages`, `cancel_by_patient`, `hand_back`, `public_clinic`, `claim_notices`, `queue_reminders`, `queue_health`. Staff: `mark_read`, `take_over`, `send_reply`, `send_details`, `retry_message`, `mark_handled`, `schedule_follow_up`, `cancel_follow_up`, `broadcast_audience`, `send_broadcast`, `save_notification_settings`, `resume_sending`. Payments, staff: `record_desk_payment`, `request_payment_link`, `request_refund`, `resolve_payment`, `save_pay_mode`; server: `start_payment`, `apply_payment`, `apply_refund`, `claim_payment_work`, `claim_refunds`, `queue_paylink`, `save_razorpay_keys`.

A trigger moves payments to the new appointment on rescheduling, and on cancellation closes open links and flags money still held. Owners and receptionists read payments and refunds; doctors do not.

Plans and billing are readable only by platform admins, who write through `save_plan`, `set_subscription`, `create_invoice`, `close_invoice`. `platform_clinics`, `platform_usage`, `platform_connection` and `platform_health` return counts and statuses only. `clinic_report` is for the clinic's owner.

Live queue: a trigger on `appointments` sends an empty message on the private Realtime channel `queue:{clinic_id}`; a policy on `realtime.messages` lets only that clinic's active members receive it.

## Row-level security
- RLS enabled on every table, with explicit `grant`s. No table is reachable without a policy.
- Helpers `is_member(clinic_id, roles[])` and `is_platform_admin()` are `security definer` with a fixed `search_path`.
- Doctors see appointments where `doctor_id` is their own, and patients who have one.
- Secrets, `webhook_events` and queues: no client policies at all.
- `check_request` runs before every API request and refuses a password-only session for anyone with two-step sign-in on. Platform powers require it (`is_platform_admin`).
- Platform admins read clinics, plans, usage counts and health views, not patients, chats or appointments.

## Indexes
| Index | For |
|---|---|
| GiST from the exclusion constraint | Overlap checks |
| `appointments (clinic_id, branch_id, start_at)` | Calendar |
| `appointments (doctor_id, start_at)` | Slots, queue |
| `appointments (patient_id, start_at desc)` | History |
| `appointments (start_at) where status='booked'` | Reminders |
| `appointments (hold_expires_at) where status='held'` | Expiry |
| `contacts unique (clinic_id, wa_user_id)`, `unique (clinic_id, phone)` (partial, non-null) | Matching |
| `patients` trigram on name | Search |
| `messages (conversation_id, created_at)` | Inbox |
| `messages (next_attempt_at) where status='queued'` | Sending |
| `webhook_events (received_at) where processed_at is null` | Stall monitor |
| Every foreign key and every `clinic_id` | Joins and RLS |

## ER diagram
```mermaid
erDiagram
  clinics ||--o{ branches : has
  clinics ||--o{ memberships : has
  profiles ||--o{ memberships : holds
  clinics ||--o{ doctors : has
  clinics ||--o{ services : offers
  clinics ||--o| whatsapp_accounts : connects
  clinics ||--o| razorpay_accounts : connects
  clinics ||--o{ subscriptions : pays
  subscriptions ||--o{ invoices : bills
  doctors ||--o{ schedules : works
  branches ||--o{ schedules : at
  doctors ||--o{ time_off : takes
  doctors ||--o{ queue_sessions : runs
  clinics ||--o{ contacts : has
  contacts ||--o{ patients : "books for"
  contacts ||--o{ consents : gives
  contacts ||--o| conversations : chats
  conversations ||--o{ messages : contains
  patients ||--o{ appointments : has
  doctors ||--o{ appointments : sees
  branches ||--o{ appointments : hosts
  services ||--o{ appointments : for
  queue_sessions ||--o{ appointments : tokens
  appointments ||--o{ appointment_events : logs
  appointments ||--o{ payments : paid_by
  payments ||--o{ refunds : has
  clinics ||--o{ templates : owns
```

## Size
At full year-one load, status webhooks are most of the rows (up to a few million a month). Status payloads are trimmed to metadata after 30 days. See retention in SECURITY_COMPLIANCE.md.
