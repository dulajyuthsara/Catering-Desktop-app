# Design Foundation

Provisional starting values. `ui-ux-designer` may refine them in Phase 0, and the accent changes when the client's logo arrives (PC-10). Names stay stable so that only values change.

## Colour tokens

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--canvas` | `#F5F6F4` | App background | |
| `--surface` | `#FFFFFF` | Panels, tables, inputs | |
| `--text` | `#1C2321` | Main text | 14.8:1 on canvas |
| `--text-muted` | `#56605C` | Secondary text | 6.0:1 on canvas |
| `--line` | `#D9DDDA` | Dividers only, not control outlines | |
| `--control` | `#7C8783` | Input and button outlines | 3.7:1 on surface |
| `--accent` | `#0F5C4D` | Primary action, selection | 7.9:1 with white text |
| `--focus` | `#1B66C9` | Focus ring | 5.1:1 on canvas |

| Status | Text | Background | Contrast | Example meaning |
|---|---|---|---|---|
| Success | `#1E6436` | `#E6F3EA` | 6.3:1 | Returned, paid |
| Warning | `#7A4A00` | `#FCF1DC` | 6.7:1 | Due today, part paid, low stock |
| Danger | `#A32018` | `#FBEAE8` | 6.5:1 | Overdue, short, missing |
| Info | `#1F4F82` | `#E7EFF8` | 7.2:1 | Confirmed, out |

Draft and cancelled use neutral tones. Recalculate contrast whenever a value changes, including for the client's brand colour. If that colour fails, use it for decoration only.

## Type, space and shape

- **Fonts:** Segoe UI for interface text, which Windows 11 includes, with bundled Noto Sans Sinhala for Sinhala. Choose any other typeface only if it is bundled and licensed.
- **Scale:** 12 captions, 14 body and tables, 16 section titles, 20 page titles, 24 for key figures only. Weights 400 and 600.
- **Line height:** about 1.45 for body. Check Sinhala, whose marks sit above and below the line.
- **Figures:** `font-variant-numeric: tabular-nums` in tables and totals.
- **Spacing:** 4, 8, 12, 16, 24, 32. Table rows about 36-40 px high. Click targets at least 32 px high.
- **Radius:** 4 px for controls, 6 px for panels. **Shadow:** only for things that float.
- **Motion:** 120-160 ms for state changes, and none with reduced motion.

## Components to define once

Button (primary, secondary, quiet, danger), text input, money input, quantity input, date and date-range picker, customer picker, item picker with live availability, select, checkbox, table, filter bar, status label, summary panel, dialog, message banner, toast, empty state, page header, tabs.

Notes on the demanding ones:

- **Money input:** accepts "12500", "12,500" and "12500.50", formats on blur, and sends integer cents.
- **Item picker:** searches English and Sinhala names, and shows "48 available for these dates" beside each result.
- **Status label:** text plus colour, with a fixed vocabulary. Show each status dimension in its own labelled place.
- **Toast:** for success only. Errors stay visible until handled.

## Usability review

For each main flow, record the steps, time and hesitations:

1. Take a combined booking for a returning customer while "on the phone".
2. Handle a stock conflict and confirm with a reason.
3. Send out equipment in two trips.
4. Collect with some items missing and one damaged.
5. Record an instalment and print the bill.
6. Find who owes money and who has overdue items.
7. Make a backup and say whether the data is safe.

Rate findings: **Blocks** (cannot finish), **Misleads** (finishes with wrong data), **Slows**, **Polish**. The first two must be fixed.

## Screenshot acceptance

Capture each screen at 1366x768 and 1920x1080 at 100% scaling, plus 1366x768 at 125%, in the normal, dense, empty, error and dialog states. Accept only if:

- [ ] Nothing is clipped, overlapping or unexpectedly truncated.
- [ ] The eye lands first on the most important information or action.
- [ ] Columns align, and amounts line up at the decimal point.
- [ ] Sinhala is fully shaped and vertically unclipped.
- [ ] Spacing, type and colour match tokens and neighbouring screens.
- [ ] Printed in greyscale, statuses are still distinguishable.
- [ ] The screen would not be mistaken for a generic admin template.
