# Renderer: how to add a page

Read this, `docs/UI_UX_DESIGN.md` (tokens, components, wording), `docs/design/SCREENS.md`, and the items pages in `pages/items/` (the reference). Plain ES modules, no framework, no bundler. Pages are served from `app://ui/`, shared code from `app://ui/shared/` (import it as `'/shared/money.js'`).

## Rules

1. **No `innerHTML`** (eslint refuses it). Build nodes with `h()`. Text is always a text node, so `<img src=x onerror=alert(1)>` shows as text.
2. **No calculation of money, stock, availability or balances.** Format only: `money(cents)`, `count(n)`, `formatDate(d)`. If the screen needs a number the main process does not give, ask for a new IPC field. Never add up lines in the page.
3. **Money is integer cents, dates are `YYYY-MM-DD`.** Parse with `lib/parse.js`, display with `lib/format.js`. No `parseFloat`, no `new Date()` for business dates (`session.today` is the business date).
4. **Business rules live in the main process.** The page shows rules and shows the refusal; it never decides.
5. No inline `style="..."` in HTML and no inline scripts (the policy blocks them). Setting `element.style.x = ...` from JavaScript is fine. No remote assets. Tokens only: no one-off colours, sizes or spacing.
6. Wording follows section 8 of the UI document: "Save item", "Close", "Not yet", never "Cancel" (reserved for cancelling a booking), never codes in the main text.
7. Never disable Save. Let the click show every problem. Disable only what is impossible, with the reason (`disable(button, reason)`).
8. A refused save never clears what was typed. Errors go beside the fields (`createForm` does this).
9. Every list and panel has four states: loading (skeleton), first use (empty), no results, error ("Could not load X. Your data is safe." with Try again).

## Adding a page group

`pages/registry.js` lists every group: dashboard, calendar, bookings, customers, rentals (send out, collect back, missing and damaged), items, menu, costing, invoices, payments, expenses, accounting, reports, activity, backup, settings. A group is a folder whose `pages/<group>/index.js` exports `routes`. A new group needs that folder and one line in `LOADERS` in `registry.js`. An address whose group is not listed shows "Page not found".

```js
// pages/items/index.js
export const routes = [
  { path: '/items', title: 'Rental items', mount: mountItemList },
  { path: '/items/categories', title: 'Item categories', mount: mountCategories },   // literal routes win over :id
  { path: '/items/:id', title: 'Rental item', mount: mountItemDetail },
];
```

The first part of the address names the group, so `/rentals/dispatch` is in `rentals`. The menu is `shell/nav.js` (one list; the routes there are the ones above). Add a stylesheet as `styles/pages/<group>.css` and link it in `index.html`.

### The page function

`mount(ctx)` may be async. It may return a cleanup function. Everything registered through `ctx` is removed for you.

```js
ctx.params      // { id: '12' } from /items/:id
ctx.query       // { view: 'missing' } from #/rentals/losses?view=missing
ctx.main        // the scrolling content element: fill it with ctx.main.replaceChildren(...)
ctx.state       // a plain object kept while the program is open: put filters, page and sort here
ctx.signal      // AbortSignal, aborted when the person leaves the page
ctx.setHeader({ title, breadcrumbs: [{ label, href? }], statusRow: Node, subtitle, actions: [Node] })
ctx.navigate('/items/12')                  // also accepts 'items/12' and '#/items/12?x=1'; asks before leaving unsaved work
ctx.rename('/bookings/BK-1042')            // new address for the same page, nothing reloaded
ctx.on('data-changed', fn)                 // also 'backup-changed', 'day-changed'
ctx.shortcuts.set('new' | 'save' | 'find', fn)   // Ctrl+N, Ctrl+S, Ctrl+F. Ignored while a dialog is open or an input method is composing
ctx.guard(() => form.isDirty())            // "Leave without saving?" on navigation, and when the window closes
ctx.restoreScroll()                        // call after rows are drawn; also done once after mount
ctx.isCurrent()                            // false once the person has gone elsewhere: stop work after an await
```

Check `ctx.isCurrent()` after every `await` that draws. A slow answer for a page the person has left must not draw.

### Calling the main process

```js
import { api, ApiError, detailsOf, messageOf, newRequestId, onEvent } from '../../lib/api.js';

const result = await api.items.list({ page: 1, pageSize: 50 });   // returns data, or throws ApiError
const raw = await api.raw('items', 'get', { id });                   // { ok, data } | { ok: false, error }, never throws
```

`ApiError` has `.code`, `.message` (written for staff), `.fields` (messages by field name), `.details`, `.isStale`, `.isValidation`. Use `messageOf(error)` for the main text and `detailsOf(error)` for "Show details". Creating things needs a `requestId`: `createForm` makes one for you; otherwise `newRequestId()`.

Operations are `window.api.<module>.<action>`; the true list is `src/preload/preload.cjs`, the shapes are in `src/main/ipc/*.ipc.js`.

## Forms

`lib/form.js`:

```js
const form = createForm({
  fields: { code: textField({...}), rentalPriceCents: moneyField({...}) },   // field name = payload key
  title: 'Item',                      // "Item not saved. Fix 2 things:"
  summary: true,                      // list of problems in a banner (use for long forms)
  validate: (values) => ({ nameEn: 'Enter a name' }),     // optional extra checks, by field name
  submit: async (values, requestId) => api.items.create({ requestId, ...values }),
  onSaved: (result) => {},
  onReload: () => {},                 // adds a Reload button when the record was changed by someone else (STALE_VERSION)
  onRefused: (error) => false,        // see the refusal first; return true if you showed it yourself
  busyLabel: 'Saving...',
});
form.slot            // put this node at the top of the form: banners appear here
form.setButton(btn)  // the save button: shows "Saving...", ignores clicks while busy
form.submit()        // checks, shows every error, focuses the first one, sends. Returns true when saved
form.isDirty()  form.markClean()  form.values()  form.watch() / form.unwatch()  form.bindKeys(el)   // Ctrl+S inside el saves
```

- A click on Save never stays quiet: every message appears beside its field and the first problem is focused.
- The same request id is reused if the same input is sent again, and renewed when the input changed.
- A refusal with `details.fields` goes to the fields of the same name. Anything else becomes a banner. Input is never cleared.
- In a **page**, call `ctx.guard(() => form.isDirty())`. In a **dialog**, pass `dirty: () => form.isDirty()` to `openDialog` (Esc then asks "Discard what you typed?") and call `form.watch()` so closing the window asks too. See `pages/items/item-dialog.js`.

### Fields (`components/fields.js`)

Every field returns `{ name, el, input, get(), set(v), setError(msg|null), validate() -> msg|null, focus(), onChange(fn) -> stop, hasError(), reset(v) }`. Put `field.el` in the layout.

```js
textField({ name, label, value, hint, optional, placeholder, maxLength, required: 'message', inputMode, lang, readOnly, type, validate, size })
textareaField({ name, label, value, hint, optional, placeholder, maxLength, rows, required, lang })
selectField({ name, label, options: [{ value, label, disabled? }], value, hint, optional, placeholder, required, size })   // field.setOptions(list, keep)
checkField({ name, label, checked, hint })                          // get() -> boolean
radioField({ name, label, options: [{ value, label, hint? }], value, hint, optional, required, segmented })   // segmentedField(...) is the same with segments
moneyField({ name, label, value: cents|null, hint, optional, required: 'message', allowZero, large })        // get() -> integer cents | null
quantityField({ name, label, value, min, max, unit, hint, optional, required, buttons, maxMessage })          // get() -> integer | null
dateField({ name, label, value: 'YYYY-MM-DD', hint, optional, required, today })                               // get() -> 'YYYY-MM-DD' | ''
dateRangeField({ from: {name,label,value}, to: {...}, caption, today })   // returns { el, from, to }: pass from and to to the form separately
searchField({ label, placeholder, value, onSearch, width })               // { el, input, focus(), get(), set() }; 250 ms debounce, Esc clears
```

`required` is the message shown when empty, written as what is wrong then how to fix it. Optional fields get "(optional)" after the label; all others are required (no asterisks). Local checks are for quick feedback; the main process still checks everything.

### Combobox (`components/pickers.js`)

```js
combobox({ name, label, search: async (query) => options, optionKey: (o) => o.id, optionText: (o) => o.name,
  renderOption: (o) => Node|string, renderChosen: (o) => Node, isDisabled: (o) => bool, minChars: 2, value, placeholder,
  hint, optional, required: 'message', addNew: { label: 'Add new customer', onSelect: (query) => {} }, emptyText: (query) => string })
```
Standard field interface; `get()` returns the chosen option or `null`. Use it for customers, rental items and menu items, with `search` calling the matching `*:pick` or `*:list` operation.

## Tables and lists

`components/table.js`:

```js
const table = dataTable({
  label: 'Rental items', columns, rowKey: (r) => r.id, rowHref: (r) => `#/items/${r.id}`,
  rowMenu: (r) => [{ label, icon?, onSelect, danger?, disabled?, reason?, separator?, heading?, checked? }],
  rowMenuLabel: (r) => `Actions for ${r.code}`, sort: { key, direction }, onSort: ({ key, direction }) => {},
  density: 'normal' | 'dense' | 'two-line', className,
});
// columns: [{ key, label, sort?: 'serverKey', num?: true, width?: '96px', primary?: true, className?, cell: (row) => Node|string }]
table.el                       // put in the page
table.setLoading()             // skeleton rows
table.setRows(rows, { footer: { label: 'Total of 32 rows', cells: { owned: '1,200' } } })   // footer totals come from the main process, over all matching rows
table.setSections([{ title: 'December 2026', rows, footer }], { footer })   // rows under headings, each with its own totals
table.setEmpty(emptyState(...)) / table.setError(errorState(...)) / table.setSelected(key) / table.setSort(sort)
```

`onOpen: (row) => {}` in place of `rowHref` opens a drawer or dialog from the row instead of another page.

Text left, numbers right (`num: true`). Mark the first column `primary: true` so it holds a real link (the keyboard target); clicking elsewhere in the row opens it too. Sorting, filtering and paging happen in the main process: `onSort` changes your query and you reload. Pager: `pager({ page, pageSize, total, onPage, onPageSize })` (hidden when everything fits). Filter bar: `filterBar({ controls: [Node], noun: 'items', onClear })` returns `{ el, setCount(shown, all?), setActive(bool), clearFilters(), clearCount() }`.

**`components/list-page.js`** builds a whole list page from a description (tabs, filters, table, totals, pager and all four states):

```js
mountListPage(ctx, {
  noun: 'customers', label, tabs, filters: [
    { type: 'search', key, label, placeholder },
    { type: 'select', key, label, any, options: [{ value, label }] | () => Promise<options> },
    { type: 'check', key, label },
    { type: 'dates', from: 'from', to: 'to', label },
  ],
  columns, load: (query) => api.customers.list(query), rowHref, rowMenu, rowMenuLabel, footer: (result) => ({ label, cells }),
  defaultSort, fixed, empty: { icon, title, text, action },
});
```
Read the comment at the top of the file for the rest. `pages/items/list.js` does the same by hand and shows every moving part.

## Components (`components/`)

| File | Exports |
|---|---|
| `buttons.js` | `button({ label, icon, variant: 'primary'\|'secondary'\|'quiet'\|'danger'\|'danger-outline', size: 'sm'\|'lg', onClick, type, title, disabledReason, className })`, `iconButton({ icon, label, onClick, danger, size })` (always labelled), `setBusy(btn, busy, busyLabel)`, `disable(btn, reason)` |
| `dialog.js` | `openDialog({ title, size: 'sm'\|'md'\|'lg', body, footer: [Node], dirty, onSubmit, onClose, initialFocus, closable })` -> `{ element, body, close(result), requestClose(), closed: Promise, setFooter(nodes) }`; `confirmDialog({ title, text, children, confirmLabel, cancelLabel = 'Not yet', danger })` -> `Promise<boolean>` (focus starts on the safe button); `confirmLeave()`; `openDrawer(options)`; `isDialogOpen()` |
| `banner.js` | `banner({ tone: 'info'\|'success'\|'warning'\|'danger', title, text, children, action: { label, onClick }, dismissible })`, `focusBanner(el)` |
| `toast.js` | `toast(text, { action: { label, onClick } })`. Success only, never for errors |
| `states.js` | `emptyState({ icon, title, text, action: { label, icon, onClick } })`, `errorState({ title, message, details, onRetry })`, `skeleton({ rows, label })`, `skeletonRows(columns, rows)` |
| `status.js` | `statusLabel(dimension, key, { text })` from `STATUS_LABELS` (`'booking'`, `'rental'`, `'payment'`, ...), `statusPill(text, tone)`, `itemStatusLabels(item)` |
| `name-pair.js` | `namePair({ nameEn, nameSi }, { strong })` (English line, Sinhala beneath, `lang="si"`), `namePairInline`, `namePairText` |
| `panel.js` | `panel({ title, actions, body, flush })`, `definitionList([[label, value, { lang }]], { stacked })` (empty shows "Not set") |
| `tabs.js` | `tabs({ items: [{ id, label, count }], active, label, onChange(id, panelEl) })` -> `{ el, panel, start(), select(id), current(), setCount(id, n) }` |
| `stepper.js` | `stepper({ steps: [{ id, label }], current, onSelect, vertical, label })` -> `{ el, setCurrent, setState(id, 'complete'\|'error'\|'') }` |
| `menu.js` | `openMenu(trigger, items, { align, direction, label })`, `rowMenuButton(label, getItems)`, `closeMenu()` |
| `tiles.js` | `statTile({ label, value, hint, href, isMoney, alert })` |
| `page-header.js` | `renderPageHeader(host, spec)`; pages use `ctx.setHeader` |
| `tooltip.js` | `attachTooltip(el, text \| () => text, { onlyWhenTruncated })` |
| `charts.js` | `columnChart({ label, series, rows, format, axisFormat, whole, caption })`, `barChart({ label, rows, color, format, head })`, `segmentedBar({ label, parts, format, head })`, each -> `{ el, toggle }`; `toggle` is the "Show as table" button for the panel head. Figures come ready from the main process; colours are the `--chart-*` tokens |
| `live-panel.js` | `livePanel({ title, noun, load, render: (result) => ({ body, actions }), isCurrent, rows, flush, className })` -> `{ el, reload }`. Loads its own records, with its own skeleton and "Try again", so one failure never empties a page |
| `filters.js` | `buildFilters(filters, state, changed)`, `blankFilters(filters)`. Kinds: `search`, `select`, `check`, `dates` and `pick` (one record, for example a customer) |
| `filter-bar.js`, `pager.js` | `filterBar({ controls, noun, onClear })`, `pager({ page, pageSize, total, onPage, onPageSize })` (sizes 25, 50, 100) |
| `notices.js` | `noticeSlot()` -> one message above a page that stays until the next action; `saveFile(run, notices, problem)` for Excel and PDF saves |
| `datepicker.js` | used by `dateField` |

Shell (`shell/`): sidebar, operator chip, badges (one function, `loadBadges()`, calls `window.api.dashboard.badges()` -> `{ dispatch, returns, overdue, losses, backup }`), shortcuts, backup status line. Notices that wait for the shell: `queueNotice({ tone, title, text })` from `shell/shell.js`.

## Helpers (`lib/`)

- `dom.js`: `h(tag, props, ...children)` (props: `class`, `dataset`, `style` object, `onClick` style handlers, any attribute; `href`/`src` refuse `javascript:`), `icon(name, { size, label })` (Lucide subset in `assets/icons.js`; add an icon to the list in `scripts/build-assets.mjs` and run `npm run assets`), `uid`, `debounce`, `clear`, `focusableIn`.
- `format.js`: `money(cents)`, `amount(cents)`, `count(n)`, `dateOrDash`, and re-exports `formatDate`, `formatDateRange`, `formatDateWithDay`, `formatMonth`, `formatTime`, `formatTimestamp`, `displayName`, `fullName`, `pluralize`.
- `parse.js`: `parseQuantity(text)`, `parseDateInput(text, today)`, `readMoney(text, { allowZero })`.
- `session.js`: `session` (`businessName`, `currencySymbol`, `today`, `operator`, `operators`, `signInRequired`, `preferences`).
- `router.js`, `route-match.js`, `guard.js`, `shortcuts.js`: used by the shell.

## Sinhala and Sinhala-safe layout

- Show names with `namePair`. Never cut text with `slice` or `length`: use `.truncate` (CSS ellipsis) and a `title`. Cells with Sinhala keep `padding-block: 2px` so tall marks are not clipped.
- Put `lang="si"` on Sinhala text; line height there is `--lh-sinhala`. Do not act on Enter or shortcuts while `event.isComposing`.

## Checking your page

`npm run dev` opens the program on `.dev-data`; `node scripts/seed-dev.mjs --data-dir=<new folder>` fills a folder with a year of invented data, then `npx electron . --data-dir=<that folder>`. F12 opens the developer tools. Look at 1366x768, 1920x1080 and 1092x550, with the keyboard only, with a long Sinhala name, with a 7-digit amount, and with a refused save.
