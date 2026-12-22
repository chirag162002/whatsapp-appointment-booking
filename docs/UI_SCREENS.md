# Dashboard screens

Look and component rules: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## States every screen has
- **Loading:** skeletons. **Empty:** one line and the next action. **Error:** what failed, Retry.
- **Offline:** banner; data is marked stale.

One clinic, one login. Every screen works at 360 px.

## Public
| Screen | Path | Extra states |
|---|---|---|
| Sign in | `/login` | Wrong password, deactivated |
| Accept invite / set password | `/invite` | Link expired or used |
| Privacy notice | `/c/{clinic}/privacy` | en/hi |
| Booking terms | `/c/{clinic}/terms` | en/hi |

## Clinic
| Screen | Path | Contents |
|---|---|---|
| Today | `/` | Arrived, Booked and Finished lists with counts; Arrived, Done and No-show buttons with undo; month and arrows for other days, the day's doctors; Week view as an hour grid; Walk-in |
| Add booking | `/book` | Find or add the patient, doctor, service, date, time, walk-in |
| Appointment | `/appointments/{id}` | Details, history, reschedule, cancel |
| Patients | `/patients` | Search by name or phone |
| Patient | `/patients/{id}` | Family, visits, agreement to messages, edit, book; owner: download or erase data |
| Settings | `/settings/...` | Clinic address and phone, doctors, services and fees, timings and holidays, WhatsApp |

A banner on every screen lists patients a message did not reach.

## Non-production
| Screen | Path |
|---|---|
| WhatsApp simulator | `/dev/simulator` |
