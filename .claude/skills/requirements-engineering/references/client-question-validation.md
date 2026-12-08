# Validating the Implementation Against Q1-Q31

Run at the end of each phase for the questions it touches, and in full before release.

For each row, record **Pass**, **Fail**, **Not built** or **Blocked by PC-nn**, with evidence: a test name and run date, or a dated manual check. "The code looks right" is not evidence.

| Q | Observe in the running application | Must not happen |
|---|---|---|
| 1 | Rental items and food items are both manageable, with editable categories | Categories hardcoded |
| 2 | The real item list is loaded with quantities and prices | Sample data in the client's database |
| 3 | An item below its threshold shows a warning; an item with no threshold does not | One global hardcoded number |
| 4 | The same booking for 1 day and for 6 days has the same rental charge | Any price multiplied by days |
| 5 | Extending the return date changes availability, not the bill | An automatic late or extra-day charge |
| 6 | An order stores name, phone, address, event, time needed and transport | Required fields the client never mentioned blocking a save |
| 7 | Changing the food items on a plate changes its price | Only fixed packages available |
| 8 | Issued invoices run INV-0001, INV-0002, ... with no duplicate after a restart, void or restore | A number given to a draft, or reused |
| 9 | A conflicting booking shows available and short quantities and can proceed with a reason | A hard refusal, or a silent save |
| 10 | A draft leaves availability unchanged; confirming reduces it with no payment recorded | Reservation waiting for an advance |
| 11 | One booking has two dispatches and two returns, each with its own quantities and date | A single dispatched yes/no flag |
| 12 | Due and overdue items appear on the dashboard, and as a Windows notification while offline | Reliance on SMS, email or internet |
| 13 | A shortfall at collection is listed with a pay-or-return date of the next day | Items vanishing from the outstanding list |
| 14 | Confirming a loss proposes the full replacement price and puts it on the bill once | A rental price used as the replacement price; a double charge |
| 15 | The bill follows the client's sample | Sign-off without the sample |
| 16 | The bill shows logo, business name, address, phone, and terms and conditions | Invented details; VAT or bank details nobody asked for |
| 17 | The bill is in English, and a Sinhala menu name prints correctly | Boxes or broken letters |
| 18 | A booking runs from confirmation to completion with no advance | Advance required anywhere |
| 19 | Three payments on one booking each show date, method and amount, and the balance is right | Earlier payments overwritten |
| 20 | No security deposit field or calculation exists | Deposit features |
| 21 | Cancelling before preparation starts leaves nothing owed | An automatic cancellation charge |
| 22 | Cash, bank transfer and cheque are the choices | Card or online payment options |
| 23 | All nine cost types exist as starting categories | Missing categories |
| 24 | An expense saves without any event | An event required or prompted for |
| 25 | A month shows income, costs, profit and money owed, plus the agreed accounting records | Invoices counted as income |
| 26 | The installed app runs on the client's Windows 11 computer | Claimed from a developer machine only |
| 27 | Every staff member sees the same data on that computer | Separate databases per Windows account |
| 28 | A daily backup and an after-change backup appear in the synced folder | Claims that the upload finished; the live database in that folder |
| 29 | The client's logo and details appear on the bill | Placeholders in production |
| 30 | Installation and training dates are agreed | |
| 31 | Each food item has a cost, shown against its selling price | Costs on customer documents, or posted as expenses |

Then check the seven features in the Project Description, section 3. Feature 3 ("charge follows the period") passes by **not** following the original wording, because Q4 and Q5 override it.
