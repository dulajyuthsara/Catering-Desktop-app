---
name: invoice-generation
description: Implements and reviews A4 invoice design, INV-0001 numbering, immutable invoice snapshots, corrections, multi-page layout, print preview and offline PDF output with Electron printToPDF and Sinhala item names. Use when issuing, correcting, rendering, printing or storing invoices.
---

# Invoice Generation

## Purpose
Give customers a professional, accurate bill that can be reproduced exactly years later.

## When to use
Invoice issue, numbering, voiding, supplementary charges, templates, PDF, printing or preview.

## Scope and responsibilities
In: issuing, snapshots, corrections, template, PDF and print.
Out: the balance formula (`financial-accounting`), font and script detail (`sinhala-localization`).

## Relevant requirements
Q8 (INV-0001 style), Q14 (replacement charges on the bill), Q15 (sample bill, not received), Q16 (logo, business name, address, phone, terms and conditions), Q17 (English bill, Sinhala item names), SR 4.6.

## Required input
Booking charge lines from snapshots, payments as of issue, business settings (PC-10, PC-11), operator and request ID.

## Standards
**Numbering**
- Drafts and previews have no number. Assign it at issue, inside the `IMMEDIATE` transaction that stores the snapshot.
- Store an integer sequence and the formatted text, both `UNIQUE`. Pad to four digits, and let it grow: 9999 is followed by `INV-10000`. Sort by the integer.
- Void invoices keep their number. If rendering the PDF fails after the commit, the invoice is still issued: render again from the snapshot, and do not take a new number.
- **After a restore**, numbers issued since that backup are already with customers. Ask staff for the last number given out and move the sequence past it.

**Snapshot.** At issue, store everything printed: business details, logo reference by content hash, terms, customer details, event details, lines, totals, payments as of issue, and template version. Reprints read only the snapshot. Keep old template versions so old invoices render the same.

**Payments after issue.** The stored original never changes. A copy for the customer may add a block labelled "Payments received as at <date>" next to the frozen charges.

**Corrections.** Issued invoices are never edited.
- Wrong content: void with a reason, then issue a new one that refers to it.
- Charges found later, such as losses: a supplementary invoice with its own number that refers to the first (provisional, PC-24).
- Supplementary and original together equal the booking's charges. Never repeat a line on both.

**Content.** Logo, business name, address, phone, invoice number and issue date, customer, event date and place, rental period, lines with quantity, unit price and amount, transport, replacement charges, total, payments, balance, terms. Do not add VAT, bank details or a signature unless asked: the client was offered them and chose others. Never print cost, margin, override notes or internal remarks (F-13). Never invent business details or terms. Block issue while required settings are empty.

**Layout**
- A4 portrait with margins every office printer can handle. Right-align amounts with tabular figures, and print "LKR" with the totals.
- Repeat the table header on each page, keep rows whole (`break-inside: avoid`), keep the totals block together, and show "Page x of y" with the invoice number.
- Readable in black and white. Do not rely on colour.

**Rendering**
- Use a hidden window from the hardened factory, the app protocol, and local fonts and images only.
- Wait for `document.fonts.ready` and for images to decode before `printToPDF` with A4, `printBackground` and `preferCSSPageSize`.
- Preview shows the same document that will be printed.
- Write to a temporary file and then rename it. Build the file name from the invoice number. If the target is open in a PDF viewer, say so and offer another name.

## Business rules and invariants
F-01, F-03, F-04, F-05, F-08, F-09, F-13. Issuing an invoice creates no income entry.

## Workflow
1. Build the invoice view model from snapshots, with no cost fields in it.
2. Recalculate line amounts and totals and compare them with the booking.
3. Show the preview, and issue on confirmation in one transaction.
4. Render from the stored snapshot, save, then offer open and print.
5. Verify using the checklist, on paper at least once per template change.

## Edge cases
- 1 line, 40 lines, and a page break just before the totals.
- Very long English and Sinhala names; a name in only one language.
- Zero balance, overpaid balance, no payments, zero-value line.
- Missing logo, or a very wide or very tall logo.
- Two issue clicks; crash between commit and rendering; disk full.
- Business address changed after issue: old invoices keep the old address.
- Cancelled booking that has an issued invoice.

## Security considerations
Escape every field, because the template is HTML. The print window has no preload API beyond what it needs. Validate output paths. PDFs contain customer data, so keep them out of the repository and logs.

## Testing requirements
Uniqueness with double submission and across restart; a gap-free sequence when issue fails before commit; byte-equal snapshot data on reprint; text extracted from the PDF compared with the snapshot; page count for long invoices; no cost fields in the view model; Sinhala checks from `sinhala-localization`.

## Verification checklist
- [ ] Numbers are unique and never reused after void, failure, restart or restore.
- [ ] Reprint after changing prices, address and logo matches the original.
- [ ] Printed total = lines + transport + replacements, and balance = the shared function.
- [ ] Inspected at 100% on screen and on paper: alignment, page breaks, Sinhala.
- [ ] Works with the network disabled.
- [ ] Client's sample bill compared, or PC-12 noted as open.

## Definition of done
Automated checks pass, a rendered PDF has been looked at and not only generated, and the business logic and UI gates in `docs/ai/QUALITY_GATES.md` pass.

## References
- `docs/ai/BUSINESS_INVARIANTS.md`, `docs/ai/PENDING_CONFIRMATIONS.md` (PC-10 to PC-12, PC-24)
- `.claude/skills/sinhala-localization/references/test-strings.md`

## Expected output
The change, sample PDFs made from synthetic data, check results, and what was verified on screen and on paper.
