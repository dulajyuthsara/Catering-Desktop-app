# UI/UX Design System

Owner: `ui-ux-designer`. Implementers: `frontend-engineer` (three in parallel). Screen-by-screen behaviour: [design/SCREENS.md](design/SCREENS.md). Business rules live in `docs/ai/BUSINESS_INVARIANTS.md`; this file only says how they look and read.

Stack decisions (fixed): plain ES modules, `h(tag, props, ...children)`, no innerHTML, no CSS library. Bundled fonts only: Inter (interface), Source Serif 4 semibold (page titles, brand name, invoice title, nothing else), Noto Sans Sinhala (last in every stack). Icons: bundled Lucide subset, 18px in navigation, 16px inline. All user text is inserted as text nodes.

## 1. Principles

1. A ledger, not a marketing page: dense, calm, aligned. One accent (deep emerald) for the primary action and selection; every other colour means status.
2. Take a booking on the phone without hesitation: running summary always visible, nothing the user typed is ever cleared, unsaved changes are never lost silently.
3. The screen explains rules; the main process enforces them. Show owned, committed, available, short, never just "error".
4. Say what happened, whether data was saved, and what to do. Use the client's words (booking, send out, collect, missing, advance, balance, cheque).
5. No gradients, glass, cards inside cards, radii above 8px, decorative motion, or widgets without a requirement.
6. Text plus colour for every status. Must still read in greyscale print.

## 2. Tokens (paste into `styles/tokens.css`)

Names follow `design-foundation.md`. Values refined where WCAG failed (see section 3). Branding accent can change with the logo (PC-10); only `--accent*` and `--sidebar*` values change, names stay.

```css
:root {
  /* Colour: surfaces and text */
  --canvas: #F8FAFC;            /* app background */
  --surface: #FFFFFF;           /* panels, tables, inputs */
  --surface-hover: #F1F5F9;     /* row hover, table header */
  --text: #0F172A;
  --text-muted: #526074;        /* refined from #64748B (4.55:1 left no margin on tinted rows) */
  --text-placeholder: #64748B;  /* inputs only, always on white */
  --text-disabled: #94A3B8;     /* exempt from contrast, never carries meaning alone */
  --line: #E2E8F0;              /* dividers, panel borders (decorative) */
  --line-strong: #CBD5E1;       /* table header rule, neutral status border (decorative) */
  --control: #708096;           /* input and button outlines, 3:1 required */
  --scrim: rgba(15, 23, 42, 0.45);

  /* Colour: brand and action */
  --accent: #064E3B;            /* primary button, links, selection */
  --accent-hover: #065F46;
  --accent-active: #04382B;
  --accent-tint: #E8F3EE;       /* selected row, active tab fill, soft emphasis */
  --accent-text: #064E3B;       /* links and accent text on light */
  --emerald: #059669;           /* charts and icons only, never text (3.77:1 on white) */
  --gold: #D4A853;              /* sidebar active marker and invoice rule only */
  --focus: #1B66C9;             /* focus ring on light */
  --focus-on-dark: #FFFFFF;     /* focus ring on sidebar */

  /* Colour: sidebar */
  --sidebar-bg: #064E3B;
  --sidebar-text: #D1FAE5;
  --sidebar-muted: #A7F3D0;     /* group headings */
  --sidebar-hover: #075640;
  --sidebar-active: #0A6247;
  --sidebar-active-text: #FFFFFF;

  /* Colour: danger (controls) */
  --danger: #DC2626;            /* danger button fill, border */
  --danger-hover: #B91C1C;
  --danger-text: #B91C1C;       /* inline error text and danger menu items */

  /* Colour: warning icon/border only (3.19:1 on white, never text) */
  --warning: #D97706;

  /* Status pairs: text on background. Same names as the foundation. */
  --success-text: #1E6436;  --success-bg: #E6F3EA;
  --warning-text: #7A4A00;  --warning-bg: #FCF1DC;
  --danger-status-text: #A32018; --danger-status-bg: #FBEAE8;
  --info-text: #1F4F82;     --info-bg: #E7EFF8;
  --neutral-text: #475569;  --neutral-bg: #EEF2F6;
  --cancelled-text: #334155; --cancelled-bg: #E2E8F0;

  /* Chart fills (graphics, 3:1 on white; labelled with text, never colour alone) */
  --chart-income: #059669;
  --chart-expense: #B45309;
  --chart-paid: #047857;  --chart-part: #B45309;
  --chart-unpaid: #86198F; --chart-credit: #2563EB;
  --chart-grid: #E2E8F0;

  /* Type */
  --font-ui: "Inter", "Noto Sans Sinhala", "Segoe UI", system-ui, sans-serif;
  --font-display: "Source Serif 4", "Noto Sans Sinhala", Georgia, serif;
  --fs-caption: 12px;  --fs-body: 14px;  --fs-section: 16px;
  --fs-title: 20px;    --fs-figure: 24px;
  --fw-regular: 400;   --fw-strong: 600;
  --lh-body: 1.45;     --lh-tight: 1.25;  --lh-sinhala: 1.7;

  /* Space (4-based) */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 32px; --sp-7: 48px;

  /* Shape */
  --radius-control: 4px; --radius-panel: 6px; --radius-dialog: 8px;
  --border: 1px solid var(--line);
  --shadow-float: 0 4px 12px rgba(15, 23, 42, 0.14);   /* menus, tooltips, toasts */
  --shadow-dialog: 0 12px 32px rgba(15, 23, 42, 0.22); /* dialogs, drawers */

  /* Motion */
  --dur-fast: 120ms; --dur-base: 160ms; --ease: cubic-bezier(0.2, 0, 0, 1);

  /* Layers */
  --z-sticky: 10; --z-sidebar: 20; --z-menu: 30; --z-drawer: 40;
  --z-dialog: 50; --z-toast: 60; --z-tooltip: 70;

  /* Sizes */
  --sidebar-w: 232px; --sidebar-w-collapsed: 64px;
  --header-h: 56px; --stepper-h: 48px; --footer-bar-h: 56px;
  --control-h: 36px; --control-h-sm: 32px; --control-h-lg: 40px;
  --row-h: 40px; --row-h-dense: 36px; --row-h-two-line: 52px;
  --summary-w: 340px; --drawer-w: 420px;
  --dialog-sm: 440px; --dialog-md: 600px; --dialog-lg: 880px;
  --content-pad: 24px; --form-max: 960px;
}
@media (prefers-reduced-motion: reduce) {
  :root { --dur-fast: 0ms; --dur-base: 0ms; }
  *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}
@media (forced-colors: active) { .status, .btn { border: 1px solid ButtonText; } }
```

## 3. Contrast table (calculated by hand with the WCAG formula, not by a tool)

Relative luminance L = 0.2126R + 0.7152G + 0.0722B on linearised sRGB; ratio = (L1+0.05)/(L2+0.05). Re-run with a tool during review; values below may be off by about 0.1.

| Foreground on background | Ratio | Needs | Result |
|---|---|---|---|
| `--text` #0F172A on `--surface` | 17.85 | 4.5 | Pass |
| `--text` on `--canvas` | 17.06 | 4.5 | Pass |
| `--text` on `--surface-hover` | 16.3 | 4.5 | Pass |
| `--text` on `--accent-tint` | 15.7 | 4.5 | Pass |
| `--text-muted` #526074 on surface / canvas / hover / accent-tint | 6.39 / 6.11 / 5.83 / 5.63 | 4.5 | Pass |
| Original #64748B on canvas | 4.55 | 4.5 | Pass but no margin on tinted rows, so replaced |
| `--text-placeholder` #64748B on surface | 4.76 | 4.5 | Pass (inputs are white only) |
| `--accent-text` #064E3B on surface / canvas / accent-tint | 9.72 / 9.29 / 8.55 | 4.5 | Pass |
| White on `--accent` #064E3B (primary button) | 9.72 | 4.5 | Pass |
| White on `--accent-hover` #065F46 | 7.69 | 4.5 | Pass |
| White on `--accent-active` #04382B | above 9.72 | 4.5 | Pass |
| White on `--danger` #DC2626 (danger button) | 4.83 | 4.5 | Pass |
| White on `--danger-hover` #B91C1C | 6.47 | 4.5 | Pass |
| `--danger` #DC2626 as text on canvas | 4.62 | 4.5 | Pass, but use `--danger-text` for text |
| `--danger-text` #B91C1C on surface / canvas | 6.47 / 6.19 | 4.5 | Pass |
| `--success-text` on `--success-bg` | 6.27 | 4.5 | Pass |
| `--warning-text` on `--warning-bg` | 6.68 | 4.5 | Pass |
| `--danger-status-text` on `--danger-status-bg` | 6.50 | 4.5 | Pass |
| `--info-text` on `--info-bg` | 7.24 | 4.5 | Pass |
| `--neutral-text` on `--neutral-bg` | 6.74 | 4.5 | Pass |
| `--cancelled-text` on `--cancelled-bg` | 8.40 | 4.5 | Pass |
| `--sidebar-text` #D1FAE5 on `--sidebar-bg` | 8.57 | 4.5 | Pass |
| `--sidebar-muted` #A7F3D0 on `--sidebar-bg` | 7.58 | 4.5 | Pass |
| `--sidebar-text` on `--sidebar-hover` #075640 | 7.66 | 4.5 | Pass |
| `--sidebar-active-text` white on `--sidebar-active` #0A6247 | 7.37 | 4.5 | Pass |
| Tooltip: white on `--text` background | 17.85 | 4.5 | Pass |
| `--control` #708096 on surface / canvas | 4.03 / 3.85 | 3.0 | Pass |
| `--focus` #1B66C9 on surface / canvas | 5.54 / 5.30 | 3.0 | Pass |
| `--focus-on-dark` white on `--sidebar-bg` | 9.72 | 3.0 | Pass |
| `--gold` #D4A853 on `--sidebar-bg` (marker) | 4.41 | 3.0 | Pass as graphic, not as text |
| `--gold` on `--sidebar-active` (marker) | 3.34 | 3.0 | Pass as graphic |
| `--gold` on white | 2.20 | 3.0 | Fail: never text, never a button fill, never a border on white. Invoice rule is decoration |
| `--emerald` #059669 on surface / canvas | 3.77 / 3.60 | 3.0 | Graphics and icons only. Fails 4.5 as text and as a white-text button fill |
| `--warning` #D97706 on surface / canvas | 3.19 / 3.05 | 3.0 | Icon and left border only. Fails as text |
| `--chart-expense` #B45309 on surface | 5.02 | 3.0 | Pass |
| White on chart fills: paid / unpaid / credit / part | 7.17 / 7.58 / 8.40 / 5.02 | 4.5 | Pass (segment labels) |

Owner palette changes: #64748B text and #059669 / #D97706 / #D4A853 text uses are restricted as shown; `--danger` #DC2626 is kept for fills. Client branding is pending (PC-10): when the logo arrives, recompute `--accent`, `--sidebar-*` pairs; if the brand colour fails, use it for decoration only.

## 4. Typography rules

- Interface: Inter 14px/1.45, weights 400 and 600 only. Table text 14. Field labels 14/600. Captions and helper text 12 `--text-muted`.
- Page title: Source Serif 4 semibold 20px, `--lh-tight`. Sidebar brand name: Source Serif 16. Invoice title: separate template. Nothing else is serif.
- Key figures (tiles, totals panel): Inter 24/600, `font-variant-numeric: tabular-nums`. Every number in a table, total or form uses tabular figures: add `.num { font-variant-numeric: tabular-nums; text-align: right; }`.
- Money: `LKR 12,500.00`, always two decimals, right-aligned in tables, thousands separator comma, `LKR` and number separated by a non-breaking space. Large numbers (LKR 1,234,567.00) never wrap: `white-space: nowrap`. In stat tiles `LKR` is 12px muted before a 24px figure.
- Negative balances are never shown as `-LKR`. Use words: "Customer owes LKR 5,000.00", "In credit LKR 2,500.00", "Paid".
- Sinhala: `lang="si"` on Sinhala spans, `line-height: var(--lh-sinhala)`, never uppercase, never letter-spacing, never `text-overflow` cut by character counting; truncate with CSS ellipsis (`.truncate`), full text in `title`/tooltip. Do not clip: cells with Sinhala have `padding-block: 2px` and `overflow-y: visible`.
- Bilingual names use one shared helper `NamePair`: English line (14/600 in item lists, 14/400 elsewhere), Sinhala line beneath (13/400 `--text-muted`, `lang="si"`). Only one language exists: show it alone, no placeholder. In single-line contexts (chips, summary lines): "Plate / පිඟාන".
- Never apply `text-transform`. Dates: `12 Dec 2026`; with time `12 Dec 2026, 14:30` (24-hour). Weekday: `Sat 12 Dec`.
- Truncation: 1 line with ellipsis in tables; wrap to 2 lines in dialogs and summary panels. Tooltip shows the full text.

## 5. Layout

**Frame.** Left sidebar (232px, or 64px collapsed) + main column. Main column: page header, then content in a scrolling region (`<main>`); header never scrolls away. Content padding 24px (16px under 1280 wide). Skip link first in DOM: "Skip to main content".

**Sidebar.** Brand block 40px (logo slot 24px that collapses when empty, PC-10, then business name from Settings, Source Serif 16 white, one line). Nav groups with heading 20px (`--fs-caption`/600, `--sidebar-muted`, sentence case): (none) Dashboard; Bookings; Equipment; Food; Money; System. Items 32px high, icon 18, label 14, gap 8, padding-inline 12. Active item: `--sidebar-active` fill, white 600 text, 3px `--gold` bar on the inside left edge. Hover `--sidebar-hover`. Focus ring `--focus-on-dark`. Badges (derived counts, text `aria-label`): Collect back = overdue returns, Missing & damaged = open items, Invoices = Ready to bill. Badge: 18px high pill, `--danger-status-bg`/`--danger-status-text` for overdue and missing; `--neutral-bg`/`--neutral-text` for Ready to bill; hidden when 0.
Group headings are buttons that collapse the group (chevron-down / chevron-right, `aria-expanded`); state is remembered. Under 760px viewport height, System starts collapsed. At 1366x768 (client area about 1366x688) the nav fits within about 10px, so the list scrolls inside the sidebar with brand and operator chip pinned. Collapse button (`panel-left-close` / `panel-left-open`) sits in the brand row; shortcut Ctrl+B. Collapsed: icons only with tooltips, group headings become 1px dividers, badges become a 8px dot with the same `aria-label`. The sidebar auto-collapses under 1180px wide.
**Operator chip** (pinned bottom, 44px, 1px top border in `--sidebar-hover`): `user-round` 18, "Working as" (12 muted) over operator name (14/600, truncated), `chevron-up`. Click opens a menu listing staff names (radio items, current one checked), then "Manage staff names" (Settings). Collapsed: 32px circle with the first letter. Changing operator is instant, no password unless sign-in is on (PC-15: a label, not proof of identity).

**Page header** (`.page-header`, 56px, bottom border `--line`, background canvas): optional breadcrumb above title on detail pages only (12px muted, `chevron-right` separators, last segment not a link; header grows to 76px). Title row: Source Serif 20 title left; right-aligned `.page-header__actions` with exactly one primary button, up to two secondary, the rest in a "More" menu (`ellipsis`). On detail pages the five status labels sit under the title as a labelled row (see section 7). Sticky.

**Content widths.** Data screens (lists, tables, dashboard): fluid, no max width. Forms and settings: `max-width: var(--form-max)` left-aligned, never centred, so labels do not drift. Text lines in help or banners max 72ch. At 1920 use room for more rows, a second column, or a side panel, never longer text lines.

**1366x768 (client area about 1366x688, to be measured by the lead).** Content region 1134 wide, 632 high below the header. Every main task fits with no horizontal scroll and the primary action visible without scrolling. Tables show at least 12 rows at 40px. Editor: header 56 + stepper 48 + sticky footer 56 leave 528px for the form column, which scrolls alone.
**1920x1080 (client area about 1920x1000).** Content 1688 wide. Dashboard goes to three columns, tables show 20+ rows and may reveal an extra column ("Address", "Last event"), the booking summary panel stays 340px, forms stay at 960.
**125% scaling on 1366x768** gives 1092x about 550 CSS px; **150%** gives 911x about 460. Escalation: the agreed 1180x700 window minimum is larger than the screen at 125%. Recommend `minWidth 1024, minHeight 540` (DIP) and these compact rules, which also apply to any window below 1180 wide or 620 high: sidebar auto-collapses; content padding 16; rows 36px (`--row-h-dense`); page header 48px; summary panel narrows to 300px; below 1024 wide it becomes a 48px bottom bar ("Total LKR 412,500.00 . 2 items short", `chevron-up` opens it as a drawer); tables may scroll horizontally inside their own panel only at 150%. Nothing may depend on hover.

**Grid.** 12-column CSS grid, 16px gutters, used only for dashboard and detail pages; forms use a 2-column grid (label above field) inside `--form-max`, one column under 1100px.

## 6. Components

**Shared state rules** (apply to every control; component rows below list only differences).
- Default: as defined. Hover: step one tone (button fill step; ghost/row fill `--surface-hover`). Row hover shows pointer only if the row opens something.
- Focus: `:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }`. Never `outline: none`. Inside dark areas use `--focus-on-dark`. Focus inside a table cell shows the ring inset (`outline-offset: -2px`).
- Active (pressed): one tone darker; no movement or scale.
- Disabled: `--text-disabled`, `--surface-hover` fill, no hover; not focusable except through `aria-disabled`. **Never disable Save, Confirm or Record because a form is incomplete**: let the click show every problem. Disable only when the action is impossible, with a tooltip saying why ("Nothing to undo").
- Loading: spinner `loader-circle` 16 replaces the icon, label becomes the progressive form ("Saving..."), width stays fixed, `aria-busy="true"`, clicks ignored (double-submit guard; main process also deduplicates by request ID).
- Error: border 2px `--danger-text`, `aria-invalid="true"`, message below with `circle-alert` 16 in `--danger-text`, linked by `aria-describedby`; message never uses colour alone.
- Required: all fields are required unless the label ends "(optional)" in muted text. No asterisks. A one-line note at the top of any form with optional fields: "All fields are required unless marked optional."

| Component | Classes and anatomy | Variants and sizes | Component-specific states and keyboard |
|---|---|---|---|
| Button | `.btn` + `.btn--primary` (accent fill, white text) / `.btn--secondary` (surface, 1px `--control`, text colour) / `.btn--quiet` (no border, accent text) / `.btn--danger` (`--danger` fill, white). Optional leading icon 16, 8px gap, label 14/600, padding-inline 16 | Height 36 default `.btn--sm` 32, `.btn--lg` 40 (only for the single main action in a footer bar). Min width 80. One primary per view | Space/Enter. Danger buttons are never the default focus in a dialog. Loading and disabled as above |
| Icon button | `.icon-btn` 32x32 (36 in dialog headers), icon 16, always has `aria-label` and tooltip. Allowed only for universal actions: close (`x`), row menu (`ellipsis`), collapse, clear (`x`), increment (`plus`/`minus`), calendar (`calendar`) | `.icon-btn--danger` hover tint | Tab stops; Enter/Space |
| Text input | `.field__input`, 36px high, padding-inline 12, 1px `--control`, radius 4, white fill, placeholder `--text-placeholder` | `.field__input--sm` 32. Leading icon slot for search (`search`), trailing clear `x` when text present | Focus: 2px `--focus` ring replaces border colour. Escape clears a search input. Do not act on Enter or shortcuts while `event.isComposing` |
| Textarea | `.field__input.field__textarea`, min 3 rows (72px), resizes vertically only | Character counter only where a limit exists | Enter inserts a newline; Ctrl+Enter does not submit |
| Select | Native `<select>` styled `.field__select` with trailing `chevron-down`, same size as text input | Use only for 3 to 12 fixed choices. More than 12 or searchable: combobox | Native keyboard |
| Checkbox / radio | `.check` 18px box (radio 18 circle), label to the right, whole label clickable, hit area 32px high | `.check--group` for radio sets (vertical list; segmented `.seg` for payment method) | Space toggles; arrows move in radio groups |
| Search input | `.search`, text input with `search` icon, placeholder says what is searched ("Search customer, phone or booking no."), debounce 250 ms, results update in place | Width 280 in filter bars | `/` is not bound; Ctrl+F focuses the screen's search |
| Money input | `.money`: text input right-aligned, `LKR` prefix inside the box (14 muted), tabular figures. Accepts `12500`, `12,500`, `12500.50`; rejects letters and a third decimal; on blur formats `12,500.00`; sends integer cents | `.money--lg` 40 for payment amount. Error text: "Enter an amount like 12,500 or 12,500.50 (up to 2 decimals)." Zero where not allowed: "Amount must be more than LKR 0.00." | Up/Down arrows do nothing. Paste strips `LKR`, spaces and commas |
| Quantity input | `.qty`: `minus` icon button, integer input (width 64, centred, tabular), `plus` icon button; hint below "Max 48" when a limit is known | Integers only, min 0, thousands separator display ("1,200") | Up/Down +-1, PageUp/PageDown +-10, Enter commits and moves to next row's quantity. Typing above max keeps the value and shows the error (never clears) |
| Date picker | `.date`: text input with `calendar` icon button. Shows `12 Dec 2026`. Accepts `12/12/2026` (day/month/year, hint under the first date field on a screen) and `12 Dec 2026`; stores `YYYY-MM-DD` (S-11) | Popup month grid 7 columns, Sunday first, today ringed, selected filled accent. Quick links in popup: Today, Tomorrow | Alt+Down opens; arrows move a day, Up/Down a week, PageUp/PageDown a month, Shift+PageUp/PageDown a year; Enter selects; Esc closes and returns focus |
| Date range | `.date-range`: two date pickers "From" and "Until" joined by an en dash; until before from shows error "Until date is before the From date. Change one of them." Caption on rentals only: "Both dates are included. Price does not change with the number of days." | Presets in reports: This month, Last month, This year | Tab moves From to Until; picking From beyond Until moves Until to the same day and keeps focus |
| Field wrapper | `.field`: `<label>` above (14/600), optional "(optional)" muted, control, hint (12 muted) below, error replaces hint. Units are visible inside or beside the control (LKR, plates, days) | `.field--inline` label left only in filter bars | Label `for` always set. Tab order follows visual order, top to bottom, left to right |
| Customer picker | `.picker` combobox: input, listbox of up to 8 rows (name, phone, "Last event 12 Nov 2026"), last row "Add new customer". Searches name, phone digits, customer ID (Sinhala and English). Chosen: `.picker__chosen` shows name, phone, address with "Change" quiet button | Empty result: "No customer found for 'xyz'. Add new customer". Duplicate phone on new customer: banner "A customer with this phone number exists: Kamal Perera. Use that customer, or add anyway if this is a different person." | Type 2+ chars; Down/Up; Enter picks; Esc closes keeping text; Tab leaves |
| Item picker with availability | `.picker--item`: combobox listing code, `NamePair`, price per event, right-aligned availability text "48 available for 12-17 Dec". Search covers English, Sinhala, code. Rows with 0 available stay listed, text "0 available" in `--danger-text` (not hidden: staff may still override). No dates yet: "Choose dates to see availability". List virtualised (8 visible rows; thousands allowed) | Availability text comes from the main process for the chosen dates and refreshes when dates change | Enter adds line with quantity 1 and moves focus to that line's quantity; Esc closes; picker reopens focused after adding |
| Menu item picker | Same as item picker without availability: code, `NamePair`, "LKR 250.00 per serving". Archived items are not offered | Shows "(already on this plate)" and disables the row for duplicates | Same |
| Data table | `.table` inside `.table-wrap` (scrolls vertically, sticky `thead` on `--surface-hover` with `--line-strong` bottom rule). Header cells 12/600 `--text-muted`. Row 40px, hairline `--line` between rows; hover `--surface-hover`; selected `--accent-tint`. Text left, numbers right (`.num`), status labels left, actions column 40px right | `.table--dense` 36; `.table--two-line` 52 for items. Sort: header is a button (`chevrons-up-down` idle, `arrow-up`/`arrow-down` active, `aria-sort`), one sort at a time, first click ascending. Footer `tfoot` sticky bottom: totals over **all** matching rows (not just the page) with label "Total of 32 rows" | Row click opens the record; the first cell holds a real link so the row has a keyboard target; clicks inside buttons or links do not trigger the row. Row menu: `.icon-btn` `ellipsis` in the last column (`aria-label="Actions for BK-1042"`). Focus ring is inset. Loading: skeleton rows. Empty and no-results use the Empty state component |
| Filter bar | `.filter-bar`: search first (280), then selects and date range, then "Clear filters" quiet button (only when a filter is active), right side "32 of 210 bookings". Row 48px high, wraps to a second row under 1280 | Filters remembered while the app is open, so returning from a record keeps them | Tab order left to right; applying is instant (no Apply button) |
| Pagination | `.pager`: "Showing 51-100 of 210", Previous / Next buttons (secondary sm), page-size select 25 / 50 / 100 (default 50) | Hidden when everything fits one page | PageUp/PageDown scroll the table; no custom keys |
| Status label | `.status` + `.status--success|warning|danger|info|neutral|cancelled`; 22px high, padding-inline 8, 12/600, radius 4, one line. Danger and warning carry a 12px icon (`circle-alert`, `clock`) so greyscale prints still differ; neutral has a 1px `--line-strong` border | Vocabulary in section 7 is closed: no free text | Not focusable. `aria-label` equals visible text. In detail headers each label is prefixed by a 12px muted caption ("Booking", "Food", "Equipment", "Payment", "Invoice") |
| Stat tile | `.tile` (anchor): label 12 muted, figure 24/600, hint 12 muted. 76px high, 1px `--line`, radius 6, no shadow, whole tile is a link to the filtered list. A tile with a problem puts the problem in words in the hint ("2 overdue"), not only a red figure | Money tile: small `LKR` prefix | Tab stop; Enter follows link; hover border `--accent` |
| Panel | `.panel`: surface, 1px `--line`, radius 6; `.panel__head` 40px (title 16/600, right actions), `.panel__body` padding 16. Never nest a panel in a panel: inside use dividers and definition lists | `.panel--flush` body with no padding for tables | none |
| Definition list | `.dl`: dt (12 muted) and dd (14), two columns (dt 140px) in wide panels, stacked in the summary panel | Empty value shows "Not set" in muted | none |
| Summary panel | `.summary`: sticky right column, `--summary-w`, own scroll, `.panel` styling plus a bottom strip for stock status. Sections: booking number/"New booking"; Customer; Dates; Lines (compact); Subtotals; Total; Stock status; "Estimated food profit (internal)" in a collapsed disclosure | Updating: a 2px accent progress line at its top and `aria-busy`; if the main process cannot recalculate: label "Out of date" beside Total and message "Could not update the total. Your entries are kept. Try again" with a quiet button; values dim to `--text-muted` | `aria-live="polite"` on the Total and Stock status only |
| Stepper | `.stepper`: 4 buttons in a row, each a 24px numbered circle (check when complete, `circle-alert` if the step has errors) and a label; connectors are decoration | Current: accent fill and `aria-current="step"`; complete: accent outline with check; upcoming: muted outline. Steps may be visited in any order | Tab to each step; Enter/Space opens; Ctrl+Left/Right previous/next step |
| Tabs | `.tabs` underline style: 40px high, 14/600, count in muted ("Ready to bill 4"), active 2px `--accent` underline and accent text | `role="tablist"`, automatic activation | Left/Right move, Home/End, focus ring on tab |
| Dialog | `.dialog` with `.dialog--sm|md|lg` (440 / 600 / 880 wide, max-height 90% of viewport). Head: title 16/600 and `x` icon button; body scrolls; foot fixed right-aligned: secondary left, primary right. Scrim `--scrim`; backdrop click does not close. `role="dialog"` `aria-modal` `aria-labelledby` | `--dialog` radius 8, `--shadow-dialog` | Focus trapped, first field focused (confirm dialogs: the safe button). Esc closes; if fields were edited, Esc asks "Discard what you typed?" inline with Keep editing / Discard. Focus returns to the opener. Ctrl+Enter is not bound |
| Side drawer | `.drawer` right, 420px, same anatomy as dialog, used only for the calendar day list and activity details | `role="dialog"` non-modal scrim | Same focus rules |
| Confirm dialog | `.dialog--sm` with title as a question naming the action, one paragraph with the consequence, buttons named by the action ("Cancel booking", never "Yes"). Reversible actions get no confirm dialog | Danger variant: button `.btn--danger` | Initial focus on the safe button, which is left of the action |
| Banner | `.banner` + `--info|success|warning|danger`: tone background and text, left 4px bar (`--info-text`, `--success-text`, `--warning`, `--danger`), icon 16, bold first sentence, optional action quiet button, dismiss `x` only for info. Persistent until the condition ends | Placed at the top of the content region or of the affected panel | Errors `role="alert"`; others `role="status"`. After a failed save focus moves to the banner |
| Toast | `.toast`, bottom right, 360 wide, surface with success bar and `circle-check`, one line plus optional link ("Record payment"). **Success only**. Auto-dismiss 6s, paused on hover/focus, max 3 stacked | `--shadow-float` | `role="status"`, never steals focus; Esc dismisses the focused toast. Errors never use toasts |
| Empty state | `.empty` centred in the table area, max width 420: 32px Lucide icon (muted), title 16/600 (what belongs here), one line of help, the first action as primary button. Not a full-screen hero | Variants: first use, no results ("No bookings match these filters" + "Clear filters"), nothing due ("Nothing is overdue.") | none |
| Skeleton | `.skeleton`: grey bars (`--line`) in the real layout of the table or panel, shown only after 200 ms, opacity pulse (off with reduced motion) | Table: 8 rows. Panel: 3 bars | `aria-busy` on the region and visually hidden "Loading bookings" |
| Error state | `.error-state` in the affected panel: `circle-alert` 24 danger, title "Could not load bookings", text "Your data is safe. Nothing was changed.", buttons "Try again" and "Show details" (disclosure with the technical message for TriVista Labs) | Whole-screen version only for the data problem screen | Focus moves to "Try again" |
| Tooltip | `.tooltip`: `--text` background, white 12px, radius 4, 8px padding, max 280. Delay 400 ms, appears on hover and keyboard focus, Esc hides | Used only for icon buttons, truncated text and disabled reasons; never for required information | `role="tooltip"`, `aria-describedby` |
| Menu | `.menu`: surface, 1px `--line`, `--shadow-float`, radius 6, min width 200, items 36px with icon 16, separators, danger item in `--danger-text`; opens below the trigger, flips up near the bottom | Radio/check items for operator and sort | Down/Up/Home/End, type-ahead, Enter/Space, Esc closes and returns focus to the trigger |
| Timeline | `.timeline`: vertical list; each entry: 8px dot, time `12 Dec 14:30` (muted), operator name, sentence; reason in muted italics-free text below. Newest first | Used in booking History, trips, activity detail | List semantics (`<ol>`) |
| Alert list | `.alerts`: row 52px: severity label (status label), one-sentence statement with names ("40 plates are overdue from Perera (077 123 4567), due 5 Dec"), link "Open booking". Sorted by severity then date | Severities: Overdue, Missing, Due today, Conflict, Low stock, Backup | Each row's link is a tab stop |
| Month calendar | `.cal`: header month/year with `chevron-left` / `chevron-right` and "Today"; 7 columns Sunday first; cell min 96x92; day number top left; up to 3 `.cal__chip` (20px, status tone, icon + short text); "+2 more" opens the day drawer | Chip types in SCREENS.md section 8; today has a 2px accent ring | `role="grid"`; arrows move day, PageUp/PageDown month, Enter opens day drawer, Esc closes |
| Charts | `.chart` built from plain boxes by `components/charts.js` (not SVG), so text keeps its size at every window width; panel title above; axes 12px muted, grid `--chart-grid`, no 3D, no animation, no gradients; every chart is a labelled group with a legend in text, a value text for each bar (hover and focus) and a "Show as table" quiet button that swaps in an accessible table | See below | One tab stop per chart; arrow keys, Home and End move between bars; each bar is `role="img"` with its text as `aria-label` |

Chart definitions (height 200 at 1366, 240 at 1920):
1. **Income and expenses by month**: grouped bars, last 6 months (up to 12 via a select), income `--chart-income` left, expense `--chart-expense` right, y-axis in full thousands ("250,000"), caption "LKR. Income = payments received." Greyscale: position and legend order tell them apart, and bar values are in the tooltip and table.
2. **Booking trend**: bars of bookings confirmed per month (not event date), single colour `--emerald`, same period select.
3. **Expense categories**: horizontal bars sorted descending, top 6 plus "Other categories", label left, `LKR` value right of the bar, single colour.
4. **Payment status**: one stacked horizontal bar of bookings with a balance or paid: Paid, Part paid, Unpaid, In credit (fills `--chart-*`), 2px white gaps, a text legend with counts, and the count in each wide segment.
Empty chart: "No payments recorded in this period." (never a fake placeholder graph).

### 6.1 Icons (Lucide names)
Navigation 18: `layout-dashboard`, `clipboard-list` (Bookings), `calendar-days`, `users`, `truck` (Send out), `package-check` (Collect back), `triangle-alert` (Missing & damaged), `package` (Rental items), `tags` (Item categories), `utensils`, `calculator`, `file-text`, `banknote`, `receipt`, `book-open` (Accounting), `chart-column`, `hard-drive` (Backup & restore), `settings`, `history`, `panel-left-close`, `panel-left-open`, `user-round`.
Inline 16: `search`, `plus`, `minus`, `x`, `check`, `pencil`, `ellipsis`, `chevron-down`, `chevron-up`, `chevron-left`, `chevron-right`, `chevrons-up-down`, `arrow-up`, `arrow-down`, `calendar`, `printer`, `file-down` (Save as PDF), `file-spreadsheet` (Excel), `info`, `circle-alert`, `circle-check`, `clock`, `phone`, `map-pin`, `undo-2` (reverse), `trash-2` (delete unused records only), `lock`, `folder-open`, `shield-check` (verified backup), `loader-circle`, `copy`.

## 7. Status vocabulary (closed list; each dimension has its own labelled place)

| Dimension | Value (source) | Exact text | Tone |
|---|---|---|---|
| Booking | draft | Draft | neutral |
| | confirmed | Confirmed | info |
| | confirmed and started (derived) | In progress | info |
| | completed | Completed | success |
| | cancelled | Cancelled | cancelled |
| Food | not applicable | No food | neutral |
| | pending | Not started | neutral |
| | preparing | Preparing | warning |
| | served | Served | success |
| Equipment (rental) | not applicable | No equipment | neutral |
| | not dispatched | Not sent out | neutral |
| | partly out | Partly sent out | info |
| | out | Out | info |
| | partly returned | Partly collected | warning |
| | closed | Closed | success |
| Equipment flag | overdue | Overdue 3 days (days since return date) | danger |
| Payment | unpaid | Unpaid | neutral |
| | part paid | Part paid | warning |
| | paid | Paid | success |
| | in credit | In credit | info |
| | no charge | No charge | neutral |
| Invoice | not issued | Not issued | neutral |
| | issued | Issued | info |
| | void | Void | cancelled |
| Invoice kind | supplementary | Supplementary | neutral |
| Stock | enough | Enough stock | success |
| | short | Short by 50 (item count in summary: "2 items short") | danger |
| | override | Confirmed with shortage | danger |
| | not checked | Stock not checked | neutral |
| Item | active / archived | Active / Archived | success / neutral |
| | low stock (PC-05) | Low stock | warning |
| Incident | missing | Missing | danger |
| | damaged | Damaged | warning |
| | lost | Lost | danger |
| Resolution | open / charged / waived / returned / repaired / written off | Open / Charged / Waived / Returned / Repaired / Written off | warning / info / neutral / success / success / neutral |
| Deadline | return or pay by (PC-21) | Return or pay by 10 Dec; after the date: Past deadline | warning; danger |
| Money entry | posted / reversed / reversal | Recorded / Reversed / Reversal | neutral / cancelled / neutral |
| Backup | verified / failed / running / copied / not copied | Checked / Failed / Running / Copied to folder / Not copied | success / danger / info / success / warning |
| Operator | none | none | none |

"In progress" is shown only in the Booking position, never as stored data. A draft or confirmed booking with a shortage override adds the stock label "Confirmed with shortage" until resolved.

## 8. Wording guide

Client terms: booking, customer, send out, collect, missing, damaged, advance, balance, cheque, plate, rental item, food menu. Never: entity, ledger posting, transaction (alone), sync, order (for booking), user (for operator), "deposit".

| Action | Label | Never |
|---|---|---|
| Create | New booking, Add customer, Add item, Add menu item, Record payment, Record expense | Create, Submit |
| Save | Save draft, Save changes, Save item | Submit, OK |
| Booking decisions | Confirm booking, Cancel booking, Keep booking | Yes, Delete booking |
| Equipment | Send out, Send out these items, Collect back, Record collection | Dispatch, Check in |
| Money | Record payment, Record refund, Reverse payment, Correct expense | Delete payment, Edit payment |
| Invoice | Preview invoice, Issue invoice, Void invoice, Revise invoice, Add supplementary invoice, Print, Save as PDF | Generate, Finalize |
| Dialog dismiss | Close (nothing typed), Keep editing / Discard changes (something typed), Not yet | Cancel (reserved for cancelling a booking) |
| Data | Export to Excel, Save as PDF, Back up now, Restore this backup, Check this backup | Sync, Upload to cloud |
| Filters | Clear filters | Reset |

**Error pattern: what is wrong, then how to fix it, in plain words. For failures: what happened, whether anything was saved, what to do.**
- Field: "Phone number is missing. Enter a number the customer can be reached on."
- Form summary banner (focus lands here): "Booking not saved. Fix 2 things: Phone number is missing. Event date is before today." Each item is a link to its field.
- System: "The payment could not be saved. Nothing was changed, so you can try again. If it keeps failing, close the app, open it again and tell TriVista Labs."
- Conflict between users of the same data: "This booking was changed by Nimali at 14:32 while you were editing. Your entries are kept. Reload the booking to see her changes."
- Never show codes such as ENOENT or SQLITE in the main text; put them in "Show details".
- Success toast: "Payment of LKR 25,000.00 recorded for BK-1042." Past tense, includes the amount or number.
- Empty list titles say what belongs there: "No customers yet".
- Unsaved changes on leaving: title "Leave without saving?" body "You have changes that are not saved." buttons "Keep editing" (default) and "Discard changes".

## 9. Accessibility rules

- Contrast 4.5:1 for text, 3:1 for controls, focus and graphics (table in section 3). Colour never alone: every status has words; a shortage is "Short by 50", not red.
- Complete keyboard use; visible focus ring on every interactive element; no keyboard trap except dialogs (trap, then return focus to the opener). Logical tab order equals visual order. Landmarks: `nav` (sidebar), `main`, `header`, skip link.
- Real `<label>`s, `<button>` for actions, `<a>` for navigation, `<table>` with `<th scope>`. `aria-sort`, `aria-current`, `aria-expanded`, `aria-live="polite"` for totals, toasts and counts; errors use `role="alert"`.
- Click targets at least 32px high (the 18px checkbox sits in a 32px label). No action depends on hover or right-click or drag.
- 125% and 150% Windows scaling usable (section 5). No fixed pixel line-heights on text containing Sinhala. Respect `prefers-reduced-motion` and `forced-colors`.
- Do not act on Enter or shortcuts while `event.isComposing` (Sinhala input method). Never filter characters during composition.
- Notifications (Windows) show the item and count, not the customer phone or address, because the office screen is shared.

## 10. Keyboard shortcuts (the complete list)

| Keys | Action |
|---|---|
| Ctrl+N | New record for the current screen (New booking on Dashboard and Bookings) |
| Ctrl+S | Save in editors and forms (Save draft in the booking editor) |
| Ctrl+F | Focus the screen's search field |
| Ctrl+P | Print on invoice preview and dispatch note |
| Ctrl+B | Collapse or expand the sidebar |
| Esc | Close menu, picker, dialog, drawer or toast |

Shortcuts are listed in tooltips and menus. All are ignored while typing with an input method composition.

## 11. Print-safe notes

Printed output: invoice (owned by `invoice-generation`), dispatch note, collection sheet, report PDFs. `@media print`: hide sidebar, header actions, filters, toasts; white background; text `#000`; font 10.5pt for tables; page margins 15mm; `thead { display: table-header-group }` so headers repeat; `tr { break-inside: avoid }`; status labels keep their text and the 1px border but drop the fill; money right-aligned with tabular figures; no shadows; links print as text. Customer documents never show cost, margin or profit (F-13). Gold may appear only as the invoice rule. Wait for `document.fonts.ready` before printing Sinhala. Internal documents carry "Internal - not for the customer" in the footer.
