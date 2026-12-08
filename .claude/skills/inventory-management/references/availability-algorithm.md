# Availability Algorithm

Question answered: how many units of one item can be promised for every day from `F` to `T`?

## Inputs for each booking line of the item

| Value | Meaning |
|---|---|
| `from`, `to` | Rental period, inclusive |
| `booked`, `dispatched` | Quantities, with `dispatched <= booked` |
| `good`, `damagedBack`, `lost` | Returned good, returned damaged, confirmed lost |
| `out` | `dispatched - good - damagedBack - lost`. Missing units are still in `out` |
| `remaining` | `booked - dispatched` if the booking is confirmed and the line is open, otherwise 0 |

A cancelled booking has `remaining = 0` but keeps its `out`. A draft has neither.

## Steps

1. `start = max(F, today)`. If `start > T`, the period is past: skip the check.
2. `pool = on_hand + sum(out)` over all lines. Damaged units are excluded.
3. Turn each line into up to two demand intervals:
   - `out` units: from `start` to `to`, or with no end if `today > to` (overdue).
   - `remaining` units: from `from` to `to`.
4. Find the peak. Demand rises only on a day when an interval begins, so it is enough to test `start` and each interval start inside the period:
   `demand(day) = sum of quantities of intervals containing day`.
5. `available = pool - peak`. Report the peak day, so staff can see which date is the problem.

Load every line with `out > 0`, plus open confirmed lines where `from <= T AND to >= start`. Filtering `out` lines by date would lose overdue ones.

## Worked example

200 plates owned and none damaged. Request: days 1 to 7.

| Booking | Quantity | Days |
|---|---|---|
| A | 80 | 1-3 |
| B | 70 | 3-5 |
| C | 60 | 5-7 |

| Day | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Demand | 80 | 80 | **150** | 70 | 130 | 60 | 60 |

Peak 150 on day 3, so **50 are available**. Summing all overlapping bookings gives 210 and reports a shortage that does not exist.

**A is now dispatched.** `on_hand` is 120 and `out` is 80. The pool is still 200 and day 3 demand is still 80 out + 70 remaining = 150, so 50 are available. The common mistake is `120 - 150 = -30`, which subtracts A twice.

**Later events, same data:**

| Situation | Today | Pool | Peak | Available |
|---|---|---|---|---|
| 50 of A's 80 dispatched | 1 | 200 | 150 (day 3) | 50 |
| All of A returned early | 2 | 200 | 130 (day 5) | 70 |
| A not returned, overdue | 4 | 200 | 210 (day 5) | -10: already over by 10 |
| A returned 70 good, 10 damaged | 4 | 190 | 130 (day 5) | 60 |
| A returned 70 good, 10 confirmed lost | 4 | 190 | 130 (day 5) | 60 |
| A cancelled after 50 dispatched | 1 | 200 | 130 (day 5) | 70 |

In the overdue case, staff must see that booking C is at risk even though nobody changed C.

## Amending a confirmed booking

1. Compute `available` with the booking's **own** `out` and `remaining` left out of demand. Its `out` units stay in the pool.
2. It needs `out + (newBooked - dispatched)`. Returned units are not needed again.
3. Compare the two. Reject `newBooked < dispatched`.

Example: booked 50, dispatched 30, 10 returned good, changed to 60. It needs 20 + 30 = 50, not 60.

If `out` units will be held for different days than the new period, compare day by day instead of with one number.

## Confirming

Inside one `IMMEDIATE` transaction: recheck that the booking is still a draft, compute availability per item with lines aggregated, and fail with `SHORTAGE` unless an override with a reason was supplied. Then set the status and write the override and audit records. A check made earlier on screen is only advice.

## Dispatching

This is a physical question, so the date engine does not decide it. Require `quantity <= on_hand` and `quantity <= remaining`. If the dispatch would leave less than another confirmed booking needs today, warn and show that booking.
