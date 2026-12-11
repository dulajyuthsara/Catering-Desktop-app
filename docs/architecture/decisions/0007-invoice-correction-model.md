# 0007. Invoices are issued once, then voided, revised or supplemented
Status: Accepted as provisional. PC-24 is still open with the client
Date: 2026-12-08

**Context:** F-03, F-04. SR 4.6 adds losses "to the bill", and PD 5 speaks of a "final bill" after the first one. An issued invoice must never change.

**Decision:** Every confirmed booking without an invoice is listed as ready to bill. A preview has no number. Issuing takes the number and stores the snapshot in one transaction. Afterwards:
- **Void** with a reason. The number stays used.
- **Revise**: void and issue a new one that refers to it, in one transaction.
- **Supplementary**: a second invoice with only the charges posted since the first.

The active invoices of a booking must add up to what it is charged. If they do not, or its agreed content changed, the booking shows "Needs revising".

**Alternatives:** Editing issued invoices (breaks F-04). Credit notes as a separate document type (not asked for; revising covers the need).

**Verification:** Tests IN-01 to IN-09.
