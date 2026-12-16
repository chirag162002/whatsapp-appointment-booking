# Design system (dashboard and platform admin)

The approved reference layout ([design-reference.webp](design-reference.webp)), used on every dashboard and platform screen.

The public website has its own rules (the design-taste-frontend skill). Nothing here applies to it.

**For:** a receptionist on an ordinary laptop all day, often interrupted, and a doctor checking the queue on a phone. Speed and clarity come before decoration.

## Look: frosted glass, kept readable
- A very pale blue page with soft blue shapes behind, for the glass to blur. A dark navy version follows the system or the theme button.
- Glass: top bar, stat cards, panels, forms, dialogs, menus. The sidebar is translucent navy. The calendar grid, lists, tables and fields sit on solid surfaces.
- With "reduce transparency" set, or no `backdrop-filter`, surfaces become solid.

## Colour
Tokens are in `src/app/globals.css`; each holds a light and a dark value.

| Token | Use |
|---|---|
| `foreground` | Navy `#0B2554` text |
| `primary` | `#0B5CD5`. Actions and selection only (dark theme: `#7FB0FF` with dark text) |
| `card`, `popover`, `field` | Glass surface, overlays, solid surfaces |
| `blue-soft`, `green-soft`, `violet-soft` | Calendar blocks, icon tiles, tags |
| `destructive` | Destructive actions and errors |

Calendar blocks take a steady colour per service (follow-ups lavender) and always name the service.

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
- Radius: 14px panels, 10px controls, 8px badges.
- Soft blue-tinted shadows.

## Icons
Lucide. 16px in buttons and rows, 20px in navigation.

## Motion
150ms, only to show what changed (hover, an overlay opening, the undo bar). Off with "reduce motion".

## Components
| Component | Rule |
|---|---|
| Button | 36px high, 44px on phones. One primary per area |
| Status badge | Dot and label |
| Panel | Glass, title row, list of rows. Never a panel inside a panel |
| Shell | `components/shell.tsx`: sidebar, top bar (clinic, search, theme, notifications, account), bottom bar on phones |
| Row | Time or token, name, detail, status, one next action |
| Undo bar | After a status change; 10 seconds |
| Search | Ctrl/Cmd+K from anywhere; arrows and Enter |

## Behaviour
- Status changes are one click with **Undo**. Only destructive actions (cancel, erase, refund) ask first. Cancel is not undoable: the patient is told at once.
- Every screen has loading, empty, error, offline and no-permission states.
- Layouts work at 360, 768 and 1440px. Under 768px: bottom bar and the calendar opens on the day. Under 1200px: icon sidebar, and the appointment panel slides over.
- WCAG 2.2 AA: 4.5:1 text contrast, visible focus ring, every input labelled.
