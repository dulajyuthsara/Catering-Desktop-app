# Financial Worked Examples

Synthetic figures in LKR. Tests use integer cents, so 106,500.00 is `10650000`.

## FN-01 Advance, two instalments, refund

Charges: rental 25,000.00 + food 120 x 650.00 = 78,000.00 + transport 3,500.00 = **106,500.00**.

| Step | Net received | Credits | Outstanding | Payment status |
|---|---|---|---|---|
| Confirmed, no advance | 0.00 | 0.00 | 106,500.00 | unpaid |
| Optional advance 20,000.00 | 20,000.00 | 0.00 | 86,500.00 | part paid |
| Instalment 50,000.00 | 70,000.00 | 0.00 | 36,500.00 | part paid |
| Instalment 36,500.00 | 106,500.00 | 0.00 | 0.00 | paid |

Then 5,000.00 is returned to the customer. There are two different cases:

| Case | Net received | Credits | Outstanding |
|---|---|---|---|
| Price reduced: credit 5,000.00 **and** refund 5,000.00 | 101,500.00 | 5,000.00 | 0.00 |
| Refund only | 101,500.00 | 0.00 | 5,000.00, owed again |

In both cases received payments are 106,500.00, refunds are 5,000.00 and the net is 101,500.00. Issuing the invoice for 106,500.00 adds nothing to cash. Counting both the invoice and the payments would report 213,000.00, which is wrong.

When staff record a refund, ask whether the amount owed is also reduced. If so, create both entries in one transaction.

## FN-02 Cancelled before preparation, with an advance

Charges 60,000.00, advance 10,000.00. On cancellation the charges become 0.00, so outstanding is -10,000.00 (in credit). After a refund of 10,000.00 it is 0.00. The payment and the refund both remain in the ledger. Whether the advance is always refunded is not confirmed (PC-14).

## FN-03 Wrong entry and returned cheque

A cheque for 15,000.00 is recorded and then returned by the bank. Post a reversal linked to it: net received goes back by 15,000.00, and outstanding rises by 15,000.00. A payment typed as 5,000.00 instead of 50,000.00 is reversed and entered again. Neither is a refund, because no money was handed back.

## FN-04 Replacement charge after full payment

Charges 40,000.00, paid in full. A loss of 5 x 450.00 = 2,250.00 is confirmed, so outstanding is 2,250.00. If 2 units are recovered before payment, a credit of 900.00 leaves 1,350.00. If they are recovered after payment, the credit leaves the customer in credit by 900.00.

## FN-05 Monthly summary

| Entry | Amount |
|---|---|
| Invoices issued | 250,000.00 |
| Payments received | 180,000.00 |
| Payment reversals | 15,000.00 |
| Refunds | 5,000.00 |
| Expenses | 92,000.00 |
| Estimated menu cost on this month's bookings | 70,000.00 |

Income received 165,000.00; refunds 5,000.00; expenses 92,000.00; **net cash result 68,000.00**. The 250,000.00 invoiced and the 70,000.00 estimate take no part in it.

## Reconciliation checks

Run these after financial changes, migrations and restores:

1. For every booking, the balance from the shared function equals a direct sum over its entries.
2. The sum of positive balances equals the receivables total, and the sum of negative balances equals customer credit.
3. The income ledger total for a month equals the monthly summary and the Excel export.
4. Cash book: opening + in - out = closing, and closing equals the next day's opening.
5. Every reversal points to exactly one entry of the same amount, and no entry is reversed twice.
6. Each issued invoice total equals the sum of its stored lines.
7. Each active replacement charge points to one incident, and no incident has two.
