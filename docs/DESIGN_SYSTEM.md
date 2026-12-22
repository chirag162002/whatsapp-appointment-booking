# Design system (dashboard)

White and blue glass, after a reference picture the owner sent on 2026-12-22.

**For:** a receptionist on an ordinary laptop all day, often interrupted, and a doctor checking the queue on a phone. Speed and clarity come before decoration.

## Look: glass, white and blue
- A soft blue background with see-through white panels, bright edges, soft shadows and large rounded corners.
- **Blur only on the top bar, bottom bar and overlays.** Blurring every panel made scrolling lag, so keep it that way.
- Pill buttons and menu; the primary action has a blue gradient.
- Light by default; the theme button switches to a navy version and remembers it.

## Colour
Tokens are in `src/app/globals.css`; each holds a light and a dark value.

| Token | Use |
|---|---|
| `foreground` | Navy text |
| `primary` | `#1A4FD0`. Actions, selection and page titles (dark theme: `#8AB8FF` with dark text) |
| `card`, `popover`, `field` | Panels, overlays, fields |
| `blue-soft`, `green-soft`, `violet-soft`, `amber-soft`, `red-soft` | Appointment tints, initials |
| `destructive` | Destructive actions and errors |

Appointment rows are tinted by status.

### Status colours
Always a text label and a dot, never colour alone.

| Status | Hue |
|---|---|
| Booked | Blue |
| Checked in | Amber |
| With doctor | Indigo |
| Completed | Green |
| Cancelled | Grey |
| No-show | Red |

## Type
Inter (English) and Noto Sans Devanagari (Hindi), self-hosted by Next.js. Tabular numbers for times, tokens and money.

| Use | Size |
|---|---|
| Page title | 24px bold |
| Section title | 16 to 20px bold |
| Body, rows | 14px |
| Secondary | 13px |
| Inputs on phones | 16px, so iOS does not zoom |

## Space and shape
- 4px grid. Panels pad 16px; rows 10 to 12px.
- Radius: 20px panels, pill buttons and tags, 12px fields.

## Icons
Lucide. 16px in buttons and rows, 20px in navigation.

## Motion
150ms, only to show what changed (hover, an overlay opening, the undo bar). Off with "reduce motion".

## Components
| Component | Rule |
|---|---|
| Button | 36px high, 44px on phones. One primary per area |
| Status badge | Dot and label |
| Panel | `surface`: title row, list of rows. Never a panel inside a panel |
| Shell | `components/shell.tsx`: floating top bar (clinic, menu, search, theme, account), bottom bar on phones |
| Row | Time or token, name, detail, status, one next action |
| Undo bar | After a status change; 10 seconds |
| Search | Ctrl/Cmd+K from anywhere; arrows and Enter |

## Behaviour
- Status changes are one click with **Undo**. Only destructive actions (cancel, erase, refund) ask first. Cancel is not undoable: the patient is told at once.
- Every screen has loading, empty, error, offline and no-permission states.
- Layouts work at 360, 768 and 1440px. Under 1024px the month and doctors move below the day's list. Under 768px: bottom bar.
- WCAG 2.2 AA: 4.5:1 text contrast, visible focus ring, every input labelled.
