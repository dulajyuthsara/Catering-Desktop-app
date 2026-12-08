# Rental Lifecycle Scenarios

Each starts with 200 plates owned, all `on_hand`, and a confirmed booking for 150. The replacement price is LKR 450.00 (synthetic). Quantities are shown **after** each step.

## RL-01 Two trips out, two trips back, all good

| Step | on_hand | out | damaged | owned |
|---|---|---|---|---|
| Confirm | 200 | 0 | 0 | 200 |
| Dispatch 100 | 100 | 100 | 0 | 200 |
| Dispatch 50 | 50 | 150 | 0 | 200 |
| Return 90 good | 140 | 60 | 0 | 200 |
| Return 60 good | 200 | 0 | 0 | 200 |

The rental closes. No incident and no charge.

## RL-02 Damage, missing, loss, recovery

| Step | on_hand | out | damaged | owned | Charges |
|---|---|---|---|---|---|
| Dispatch 150 | 50 | 150 | 0 | 200 | |
| Return 100 good | 150 | 50 | 0 | 200 | |
| Final collection: 38 good, 4 damaged | 188 | 8 | 4 | 200 | 4 x 450 = 1,800 if confirmed |
| 8 flagged missing, resolve by the next day | 188 | 8 | 4 | 200 | |
| Next day: 3 more returned good | 191 | 5 | 4 | 200 | |
| 5 confirmed lost | 191 | 0 | 4 | 195 | + 5 x 450 = 2,250 |
| 2 damaged repaired, 2 written off | 193 | 0 | 0 | 193 | No change |
| 2 lost units recovered in good condition | 195 | 0 | 0 | 195 | Credit 2 x 450 = 900 |

Net replacement charges: 1,800 + 2,250 - 900 = **LKR 3,150.00**. The original charge and the credit both stay visible. If the customer had already paid, the credit leaves them in credit by 900 until a refund is recorded.

## RL-03 Refusals

| Attempt | Why it fails |
|---|---|
| Dispatch 151 on this booking | More than `remaining` |
| Dispatch 60 when `on_hand` is 50 and `remaining` is 60, with an override recorded | More than `on_hand` (I-07) |
| Return 101 when `out` is 100 | More than `out` |
| Return 60 good and 41 damaged when `out` is 100 | Combined quantity is more than `out` |
| Confirm 9 lost when `out` is 8 | More than `out` |
| A second replacement charge for the same incident | F-11 |
| Recover 6 when 5 were lost | More than the loss not yet recovered |
| Submit the same return twice | Same request ID: the first result is returned |

## RL-04 Cancelled after partial dispatch

Dispatch 100, then cancel. `remaining` goes from 50 to 0, `out` stays 100 and `on_hand` stays 100. The booking shows as cancelled and still appears in due and overdue lists until the 100 units are settled.

## RL-05 Overdue without any staff action

The return date passes with 60 out, and the computer is off for two days. At the next start, the booking appears as overdue with 60 units, no automatic charge is made, and other bookings that relied on those units show as at risk.

## RL-06 Correcting a wrong entry

A return of 90 good should have been 80. Add a correcting entry of -10 linked to the trip: `on_hand` -10, `out` +10. Refuse it if those 10 units have already left on another dispatch and `on_hand` would become negative.

## Questions the client has not answered

Do not decide these in code: what "second trip" means when there was only one trip, whether "next day" is a calendar day or 24 hours, whether charging is automatic (PC-21), and whether repairable damage is charged at full price (PC-22).
