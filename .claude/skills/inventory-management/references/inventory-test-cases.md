# Inventory Test Cases

Base data unless stated: 200 plates owned; A = 80 for days 1-3, B = 70 for days 3-5, C = 60 for days 5-7, all confirmed. Expected values follow the worked example in `availability-algorithm.md`.

## Availability

| ID | Case | Expected available |
|---|---|---|
| AV-01 | Request days 1-7, today 1 | 50, peak on day 3 |
| AV-02 | As AV-01, A fully dispatched | 50 |
| AV-03 | As AV-01, 50 of A dispatched | 50 |
| AV-04 | A fully returned on day 2; request 2-7 | 70 |
| AV-05 | Today 4, A still out; request 4-7 | -10, shown as over by 10 |
| AV-06 | Today 4, A returned 70 good and 10 damaged; request 4-7 | 60 |
| AV-07 | Today 4, A returned 70 good and 10 lost; request 4-7 | 60 |
| AV-08 | A cancelled after 50 dispatched; request 1-7, today 1 | 70 |
| AV-09 | Client's Q9 example: 200 owned, 150 booked on 10 Dec, 100 requested the same day | 50, short 50 |
| AV-10 | Only A exists; request days 3-4 | 120 (day 3 is shared, PC-20) |
| AV-11 | Only A exists; request days 4-5 | 200 |
| AV-12 | Add a draft for 100 on day 3 | Same as AV-01 |
| AV-13 | Confirm with no payment recorded | Reserved at once |
| AV-14 | One booking with two lines of 60 for the same item, 100 available | Short 20 |
| AV-15 | Booked 50, dispatched 30, 10 returned, amended to 60 | Needs 50 |
| AV-16 | Period entirely in the past | No check; audited |
| AV-17 | Periods across a month end, a year end and 29 February | Correct inclusive days |
| AV-18 | Computer clock at 00:15 in Colombo, which is the previous day in UTC | "Today" is the Colombo date |

## Overrides

| ID | Case | Expected |
|---|---|---|
| OV-01 | Short, no override | Rejected with quantities and peak date; nothing saved |
| OV-02 | Override without a reason | Rejected |
| OV-03 | Override with a reason | Confirmed, with one complete record per short item |
| OV-04 | Stock changed between warning and override | The record holds recalculated figures |
| OV-05 | Dispatch more than `on_hand` on an overridden booking | Rejected; stock unchanged |
| OV-06 | Overridden booking amended upward | Checked again; a new override is needed if still short |

## Physical stock

| ID | Case | Expected |
|---|---|---|
| ST-01 | Any sequence of movements | `owned = on_hand + damaged + out`, none negative |
| ST-02 | Reduce stock below future commitments | Saved with a reason; affected bookings listed |
| ST-03 | Reduce `on_hand` below zero | Rejected |
| ST-04 | Repair 4 of 10 damaged | `damaged` 6, `on_hand` +4, `owned` unchanged |
| ST-05 | Write off 6 damaged | `damaged` 0, `owned` -6 |
| ST-06 | Failure forced between the movement and the balance update | Neither is saved |
| ST-07 | Same request submitted twice | One movement |
| ST-08 | Threshold 20 with 19, 20 and 21 available | Warns only at 19 |

## Randomized check

With a fixed seed, generate items, bookings, dispatches, returns, losses and cancellations. After each step, compare the engine with a brute-force count for every day, and assert ST-01. Print the seed on failure.
