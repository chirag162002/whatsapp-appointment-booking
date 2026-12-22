# WhatsApp conversations

> Since 2026-12-22 the app serves one clinic and much of what follows was removed. See [PROGRESS.md](PROGRESS.md).

## Connecting a clinic
1. Owner clicks **Connect WhatsApp**: Meta Embedded Signup (v4). We are the Tech Provider.
2. We store the account IDs and encrypted token, register the number, subscribe to webhooks.
3. A job creates the templates (en, hi) and the booking Flow in the clinic's account. Both are per account.
4. Owner adds a payment method in WhatsApp Manager (**in INR**). Without it, service messages stop after the free tier.

Limits to plan for:
- **Before app review passes** we cannot onboard other businesses. The super admin can connect a number by hand for early testing on our own account.
- New Tech Providers can onboard 10 accounts per rolling 7 days; 200 after verification steps.
- Flows require the business to be verified. Until then the clinic uses the list and button path.
- An unverified business can message only 250 people per 24 hours outside the window. Busy clinics should verify early.
- A number used on Embedded Signup here moves to the API; the clinic does not keep using the WhatsApp Business phone app on it.

## Rules for every chat
- Fewest messages possible. Skip steps with one choice. No "please wait" messages.
- Inside the 24-hour window send free-form. Outside it, approved templates only.
- List limit: 10 rows. Buttons: 3, titles 20 characters. Longer lists page with a "More" row. A test checks every Hindi and English label.
- Never ask about symptoms or reports. If a patient sends them or any photo, document or voice note, reply once: *"Please don't share medical details or files here. Choose an option or talk to our staff."* Media is not downloaded.
- Keywords work at any step: menu / मेनू, STOP / बंद, START, human / staff / मदद, language / भाषा.

## First contact
```mermaid
flowchart TD
  A[First message] --> B[Language: English / हिन्दी]
  B --> C[Short privacy notice with link: Agree / No]
  C -- Agree --> D[Record utility consent] --> E[Menu]
  C -- No --> F[Give clinic phone number. Keep nothing further]
```

## Menu (one list message)
Book · My appointments · Clinic info and fees · Family members · Talk to staff · Language

## Book
```mermaid
flowchart TD
  S[Book] --> W{For whom?}
  W -->|Existing member| F
  W -->|Someone new| N[Name, age group, relation] --> G{Under 18?}
  G -->|Yes| H[I am the parent or guardian: Yes / No] --> F
  G -->|No| F{Flow available?}
  F -->|Yes| FL[One Flow: branch, doctor, service, date, slot]
  F -->|No| LB[List: branch > doctor > date > slot]
  FL --> HO[Hold 5 min]
  LB --> HO
  HO -->|taken| R[Show fresh slots]
  HO --> C[Summary and fee: Confirm / Change]
  C --> P{Pay setting}
  P -->|at clinic| OK[Confirmed]
  P -->|optional| OK2[Confirmed, with pay link]
  P -->|required| PL[Pay link, hold 15 min] -->|paid| OK
```
- Skip "For whom" when the contact has no other member and picks "me" on first booking.
- Dates: up to 21 free days, nine to a list page with "More".
- Token mode shows sessions, not times: "Morning (9–1), token about 12".
- Flow screens: `BRANCH_DOCTOR` → `DATE` → `SLOT` → `CONFIRM`, using data_exchange.
- If payment arrives after the hold expired, book the slot if still free. Otherwise flag it to staff, who refund or rebook. Refunds are never automatic.

## Reschedule and cancel
My appointments → pick one → Reschedule / Cancel. Reschedule reuses the date and slot steps; the old booking stays until the new one is confirmed. Cancel asks once. Past the cutoff: show clinic phone and "Talk to staff".

## Human handover
Bot sets the conversation to `human`, says staff will reply and gives the clinic phone, and goes silent. Staff can also take over or reply from the **Inbox**, and hand back there or from **Today**; it also returns to the bot after 24 hours of silence. WhatsApp policy requires this escalation path.

## STOP
Sets `opted_out_at`, withdraws consents, cancels queued messages, sends one confirmation. The patient can still message and book; we only reply. Staff see "Opted out – phone them" for delays and cancellations.

## Templates (en and hi)
| Name | Category | Variables | Buttons |
|---|---|---|---|
| `appt_confirmation` | Utility | name, doctor, date, time/token, branch | Reschedule, Cancel |
| `appt_reminder_24h` | Utility | name, doctor, date, time, branch | Confirm, Reschedule, Cancel |
| `appt_reminder_2h` | Utility | name, doctor, time, map link | – |
| `appt_delay` | Utility | name, doctor, delay, new time | Reschedule |
| `appt_cancelled` | Utility | name, doctor, date | Book again |
| `appt_rescheduled` | Utility | name, doctor, date, time | – |
| `payment_link` | Utility | name, amount, link | – |
| `payment_receipt` | Utility | name, amount, receipt no | – |
| `followup_reminder` | Utility | name, doctor, due date | Book |
| `clinic_update` | Marketing | clinic name, text | Book, Stop |

A tap on a template button is matched to its appointment by the message it was on.

Utility templates never contain offers, or Meta reclassifies them as marketing. A follow-up reminder is only for a visit that doctor scheduled. Marketing goes only to contacts with a separate marketing opt-in.

## Reminder rules
- 24 h reminder is skipped if booked less than 24 h ahead; 2 h is skipped if booked less than 2 h ahead.
- No reminders sent between 21:00 and 08:00 IST: a 24 h reminder due then goes at 20:00 the evening before; a 2 h one goes at 08:00 or is skipped if too late.
- Token mode: the 2 h reminder is relative to the session start.

## Fallbacks
| Situation | Behaviour |
|---|---|
| Unrecognised text | Menu once; second time offer staff |
| Stale button or expired chat state | "That option expired" plus menu |
| Flow unsupported, blocked or throttled | List and button path |
| Template rejected or paused | Alert owner; show affected patients to phone |
| No slots | Next available date, or staff |
| Clinic suspended or not set up | Clinic phone number |
| Send fails after retries | Listed in dashboard with reason and Retry |

## WhatsApp policy risk
Meta's policy restricts "medical and healthcare products" and telemedicine. Booking a doctor visit is not named either way. We only handle scheduling. Get the first clinic's templates approved early in Phase 4 to confirm.
