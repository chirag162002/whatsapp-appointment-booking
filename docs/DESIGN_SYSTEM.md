# Design system (dashboard and platform admin)

## New direction under review: reference layout
The owner supplied a reference picture ([design-reference.webp](design-reference.webp)) and a second brief. The dashboard built from it is at `/dev/dashboard` with demo data. Once approved it replaces the look below on every screen.

| Part | Value |
|---|---|
| Navy (text, sidebar) | `#0B2554` |
| Primary (actions, selection) | `#0B5CD5` |
| Page | very pale blue, soft blue shapes behind |
| Glass | sidebar, top bar, stat cards, appointment panel, dialogs, menus; calendar, lists and charts solid |
| Corners | 10 to 14px; soft blue shadows |
| Visit types | Consultation green, Follow-up lavender, Check-up blue, always labelled |
| Breakpoints | under 768px bottom navigation and day view; under 1200px icon sidebar and slide-over appointment panel |

Light theme only for now.

## Current look

The public website has its own rules (the design-taste-frontend skill). Nothing here applies to it.

**For:** a receptionist on an ordinary laptop all day, often interrupted, and a doctor checking the queue on a phone. Speed and clarity come before decoration.

## Look: frosted glass, kept readable
The brief first ruled out glass effects; the owner then asked for a glass theme, so glass is in, with limits:
- A fixed, soft teal and sky backdrop gives the glass something to blur. No purple.
- Glass is used for the few large surfaces only: sidebar, top bar, panels, overlays. Never on rows, buttons or badges, and never a panel inside a panel.
- Surfaces are mostly opaque (62% light, 58% dark), so text contrast holds over any part of the backdrop.
- With "reduce transparency" set, or no `backdrop-filter`, surfaces become solid.
- Blur costs graphics power, so no more than a handful of blurred areas on screen.

## Colour
Tokens are in `src/app/globals.css`; each holds a light and a dark value.

| Token | Use |
|---|---|
| `background` | Page, under the backdrop |
| `card` | Glass surface |
| `popover` | Overlays (search, menus, undo) |
| `foreground`, `muted-foreground` | Text, secondary text |
| `border` | 1px edges and dividers |
| `primary` | Deep teal `#0F766E`. Actions and selection only (dark theme: `#2DD4BF` with dark text) |
| `destructive` | Destructive actions and errors |

The sidebar is dark slate glass in both themes.

### Status colours
Always a text label and a dot, never colour alone.

| Status | Hue |
|---|---|
| Booked | Sky blue |
| Checked in | Amber |
| With doctor | Indigo |
| Completed | Green |
| Cancelled | Grey |
| No-show | Red |

## Type
Inter (English) and Noto Sans Devanagari (Hindi), self-hosted by Next.js. Tabular numbers for times, tokens and money.

| Use | Size |
|---|---|
| Page title | 20px semibold |
| Section title | 14px semibold |
| Body, rows | 14px |
| Secondary | 13px |
| Inputs on phones | 16px, so iOS does not zoom |

## Space and shape
- 4px grid. Panels pad 16px; rows 10 to 12px.
- Radius: 8px panels and controls, 6px badges.
- Shadows only on overlays.

## Icons
Lucide. 16px in buttons and rows, 18px in navigation.

## Motion
150ms, only to show what changed (hover, an overlay opening, the undo bar). Off with "reduce motion".

## Components
| Component | Rule |
|---|---|
| Button | 36px high, 44px on phones. One primary per area |
| Status badge | Dot and label |
| Panel | Glass, title row, list of rows |
| Row | Time or token, name, detail, status, one next action |
| Undo bar | After a status change; 10 seconds |
| Search | Ctrl/Cmd+K from anywhere; arrows and Enter |

## Behaviour
- Status changes are one click with **Undo**. Only destructive actions (cancel, erase, refund) ask first. Cancel is not undoable: the patient is told at once.
- Every screen has loading, empty, error, offline and no-permission states.
- Layouts work at 360, 768 and 1440px. Navigation is a sidebar from 1024px, a drawer below.
- WCAG 2.2 AA: 4.5:1 text contrast, visible focus ring, every input labelled.
