---
name: premium-ui-ux
description: Designs and reviews the desktop interface, including design tokens, layouts, forms, data tables, booking and stock-conflict flows, financial readability, accessibility and screenshot acceptance at 1366x768 and 1920x1080. Use when designing, building or judging any screen, component or user-facing text.
---

# Premium UI/UX

## Purpose
Let non-technical catering staff take a booking on the phone, quickly and without mistakes, in an interface that looks made for their business.

## When to use
Any screen, component, label, message or visual review.

## Scope and responsibilities
In: design system, layout, interaction, wording, accessibility, visual acceptance.
Out: business rules (main-process services), invoice document design (`invoice-generation`), script handling (`sinhala-localization`).

## Relevant requirements
Simple screens for a non-technical user (SR 5), dashboard content (SR 4.10), conflict decisions by staff (Q9), English interface with Sinhala names (Q17), one office computer (Q27). Logo and brand preferences are pending (PC-10).

## Required input
The task the user is doing and how often, acceptance criteria, real-looking synthetic data including long and Sinhala names, and the existing tokens and components.

## Standards
**Character.** Calm, precise and dense enough for work: a well-kept ledger, not a marketing page. One accent colour, used for the primary action and selection. Colour otherwise means status. Tokens and component rules: `.claude/skills/premium-ui-ux/references/design-foundation.md`.

**Avoid:** stock admin-template looks, gradients, glass effects, cards inside cards, large radii, oversized headings, decorative motion, icon-only buttons for unfamiliar actions, widgets nobody asked for, and wide empty space in data screens.

**Layout.** Fixed left navigation, a compact page header with title and primary action, then content. At 1366x768 the main task must fit without horizontal scrolling, with the primary action visible. At 1920x1080 use the room for more rows or a side panel, not longer text lines.

**Navigation** follows the work: Dashboard, Bookings, Dispatch & Returns, Customers, Rental Items, Food Menu, Invoices, Payments, Expenses, Reports, Settings & Backup.

**Forms**
- Labels above fields, visible units (LKR, plates, days), sensible defaults, and logical tab order.
- Validate when leaving a field and on save. Put the message beside the field and say how to fix it.
- Never clear what the user typed. Warn before leaving unsaved changes.
- Keep a running summary in view while building a booking: dates, lines, total, stock status.

**Tables.** Text left, numbers right with tabular figures. Sticky header, visible sort, row actions in a consistent place, filters that stay after visiting a record, and counts such as "32 of 210". Use pagination or virtual scrolling for long lists.

**Stock conflicts.** Show owned, available and short quantities, the peak date, and which bookings hold the items with a phone number, because staff resolve it by calling. Offer "Change quantity", "Change dates" and "Confirm anyway". The last one needs a reason and is never the default button.

**Money.** `LKR 12,500.00`, right-aligned. Say "Customer owes" or "In credit" in words, and never use colour or a minus sign alone. Label estimates "Estimated" and keep them apart from actual figures.

**States.** Design loading, empty, no results, error, and success for every screen. An empty state says what belongs there and offers the first action. An error says what happened, whether data was saved, and what to do next.

**Confirmation dialogs** are only for actions that are hard to reverse. Name the action on the button ("Cancel booking", not "Yes") and state the consequence. Focus starts on the safe choice.

**Words.** Use the client's terms: booking, send out, collect, missing, advance, balance, cheque. No "entity", "ledger posting" or "sync failed: ENOENT".

**Accessibility.** Text contrast at least 4.5:1, and controls and focus at least 3:1. Full keyboard use, visible focus, real labels, focus trapped in dialogs and returned afterwards, and status shown by text as well as colour. Usable at 125% and 150% Windows scaling.

## Business rules and invariants
The interface explains rules and never enforces them alone (S-02). Never say a backup is in the cloud (S-08). Keep the five booking statuses distinct.

## Workflow
1. Write the task in one sentence and count its steps today on paper.
2. Sketch the flow, including the conflict and error paths, before visuals.
3. Build from existing components. Add one only if nothing fits, and document it.
4. Fill it with difficult data: 40 lines, long names, Sinhala, zero, large amounts.
5. Capture screenshots and review them against the criteria in the reference file.

## Edge cases
Long Sinhala names in narrow columns, hundreds of items in a picker, 7-digit amounts, a booking with every status set, keyboard-only entry, reduced-motion preference, and a failure in the middle of saving.

## Security considerations
Render user text as text. Do not show customer phone or address in Windows notifications beyond what is needed, because the office screen is shared. All fonts and icons are local.

## Testing requirements
Keyboard walk-through of each main flow, automated accessibility checks where available, and screenshots at both resolutions for each state. Ideally, someone who did not build the screen completes the task without help.

## Verification checklist
- [ ] Main task completed at 1366x768 with no horizontal scrolling.
- [ ] Every state designed and seen, not assumed.
- [ ] Tokens only, with no one-off colours, sizes or spacing.
- [ ] Contrast and keyboard checks done.
- [ ] Wording understood by someone outside the project.
- [ ] Branding comes from settings.

## Definition of done
Screenshots reviewed and kept, usability findings resolved or recorded, and the UI/UX gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/premium-ui-ux/references/design-foundation.md`
- `docs/ai/PROJECT_CONTEXT.md`

## Expected output
A design specification, or a screen with screenshots at both resolutions, states covered, and open questions.
