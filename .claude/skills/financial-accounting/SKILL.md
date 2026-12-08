---
name: financial-accounting
description: Implements and reviews money handling, including optional advances, instalments, refunds, reversals, credits, outstanding balances, expenses, income and expense ledgers, cash book, monthly summaries and accounting exports. Use for any change that records, calculates, corrects or reports money.
---

# Financial Accounting

## Purpose
Make every balance and report agree with the recorded transactions, to the cent, and keep every correction visible.

## When to use
Payments, refunds, credits, reversals, expenses, balances, ledgers, monthly figures or exports.

## Scope and responsibilities
In: the money module, financial transactions, the balance formula, ledgers, reports, reconciliation.
Out: invoice documents and numbering (`invoice-generation`), menu estimates (`catering-menu-costing`), statutory accounting and tax (not approved).

## Relevant requirements
Q18 (advance optional), Q19 (record each payment), Q20 (no deposits), Q21 (cancellation), Q22 (cash, bank transfer, cheque), Q23 (nine cost types), Q24 (general costs), Q25 (monthly summary and accounting records). The exact meaning of "accounting records" is open (PC-18).

## Required input
Booking charges, existing transactions, amount, date, method, reference, operator and request ID.

## Standards
**Money.** Integer cents everywhere. Parse typed amounts as text ("1,250.50" becomes 125050) without going through a float, and reject more than two decimals. Format only for display and export.

**One balance function (F-08):**

```text
charges      = rental + food + transport + replacement charges
net_received = payments - payment reversals - refunds + refund reversals
outstanding  = charges - credits - net_received
```

Positive means the customer owes, and negative means they are in credit. Screens, invoices, dashboard and reports all call this function.

A draft has no charges for this purpose. Once a booking is cancelled, its rental, food and transport charges no longer count. What remains is any replacement charge and any cancellation amount staff recorded by hand (PC-14).

**Transaction types**

| Type | Changes | Use |
|---|---|---|
| Payment | Cash in | Advance, instalment or final payment. An advance is only a payment made early |
| Refund | Cash out | Money actually returned to the customer |
| Credit | Charges | Reduces what is owed, for example for a recovered item. No cash moves |
| Reversal | Cancels one linked entry in full | Data-entry mistakes and returned cheques |

A refund is not a credit. Returning money without reducing charges makes the customer owe it again.

- Amounts are positive, and type gives direction (F-07). Posted entries are never edited or deleted (F-06). An entry can be reversed once.
- A refund cannot exceed net received. An overpayment is allowed after a warning and shows as credit.
- Payments belong to a booking. Showing them against several invoices of that booking is a display allocation, oldest first, and never creates entries.
- A cheque is recorded with its number and bank. Counting it as received on the recording date is provisional (PC-18). A returned cheque is reversed with a reason.

**Six figures that must never be mixed**

| Figure | Source |
|---|---|
| Invoiced revenue | Issued, non-void invoices |
| Received payments | Payments less payment reversals |
| Receivables | Positive outstanding balances |
| Refunds | Refunds less refund reversals |
| Actual expenses | Expense entries less reversals |
| Estimated menu profit | Snapshots; never in ledgers |

**Net cash result** = received payments - refunds - actual expenses. This is the "profit" in the monthly summary, because SR 4.9 defines income as payments received. Label it so nobody reads it as accrual profit.

**Reports** use the transaction's business date in Asia/Colombo. A correction counts in the month it is made, so earlier months stay as reported. The cash book covers cash-method entries with opening balance, in, out and closing balance. Excel exports use numeric cells with a currency format and totals that equal the screen.

## Business rules and invariants
F-01 to F-13, S-03, S-11. Not in scope without approval: double-entry, chart of accounts, tax or VAT, payroll, depreciation, event-linked expenses.

## Workflow
1. Decide whether the event moves cash, changes charges, or both.
2. Work the numbers by hand first, using `.claude/skills/financial-accounting/references/worked-examples.md` as the pattern.
3. Write the entry and audit record in one transaction with a request ID.
4. Derive balances and reports from entries. If a total is cached, prove that it reconciles.
5. Run the reconciliation checks.

## Edge cases
- Refund with and without a credit; refund after cancellation; refund greater than received.
- Overpayment, exact payment, a payment of one cent, zero or negative input.
- A payment dated in an earlier month, or in the future.
- Reversing a reversal: refuse, and record a new entry.
- Replacement charge added after full payment. Booking cancelled with money held.
- Double-clicked Save. Month boundaries near midnight.

## Security considerations
Recalculate in the main process. Reversals, refunds and credits need an operator and a reason. Keep bank and cheque details out of logs. Export text that begins with `=`, `+`, `-` or `@` as text cells.

## Testing requirements
All worked examples with exact cents, idempotency, forced mid-transaction failure, month boundaries, and reconciliation across screen, PDF, Excel and database.

## Verification checklist
- [ ] One balance function, and no second formula anywhere.
- [ ] No float touches stored or calculated money.
- [ ] Issuing or voiding an invoice leaves cash income unchanged.
- [ ] No update or delete path exists for posted entries.
- [ ] Ledger totals, monthly summary and exports agree.

## Definition of done
Reconciliation passes with recorded output, and the database and business logic gates in `docs/ai/QUALITY_GATES.md` pass.

## References
- `.claude/skills/financial-accounting/references/worked-examples.md`
- `docs/ai/BUSINESS_INVARIANTS.md`, `docs/ai/PENDING_CONFIRMATIONS.md`

## Expected output
The change, a worked example in cents, reconciliation output, and open accounting questions.
