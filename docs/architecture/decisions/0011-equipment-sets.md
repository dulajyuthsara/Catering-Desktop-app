# ADR 0011: Equipment sets with their own price

- Status: Accepted (2026-12-10)
- Source: client request, relayed by the project owner on 2026-12-10: "The client want to rent the equipments as a set like Set1- 10chairs,2 buffet tables,Buffet set. Set 2- 10 chairs,tables. ... add a option to make their own Sets and in the new booking equipment part also available those created sets". Asked how a set is priced, the project owner answered: "price also dicided by the owner, make a input field for it". Recorded as PC-32 in `docs/ai/PENDING_CONFIRMATIONS.md`.

## Context

Stock, availability (peak simultaneous demand, I-04), dispatch and return trips (I-07, I-08), losses and replacement charges (F-11) all work per rental item, on `booking_items`. A set must not weaken any of them. What a set changes is the price: a set has one price typed by the owner, which is usually not the sum of its items.

## Decision

1. **Catalogue.** New tables `equipment_sets` (English and optional Sinhala name, `price_cents` typed by the owner, notes, version, archive) and `equipment_set_items` (item and units per set). A set has at least one item, each item once. Sets are archived, never deleted.
2. **A booking keeps its own copy** of each set it uses (F-05): `booking_sets` (copied names, sets booked, agreed price per set, catalogue price at the time) and `booking_set_items` (the units of each item in one set, copied when the set is added). Later changes to the catalogue set never change a booking.
3. **Stock stays per item.** The units of a set are added to that item's one line in `booking_items`. A new column `booking_items.set_qty` says how many of the line's units come from sets. `quantity` stays the total, so availability, trips, losses and the I-07 and I-08 checks are unchanged.
4. **Price.** An item line charges only its own units: `(quantity - set_qty) x unit_price_cents`. A set line charges `quantity x unit_price_cents` of the set. `rental_total_cents` is the sum of both, so the booking total, the shared balance formula (F-08) and the reports by category are unchanged.
5. **Agreed price.** A set's price may be typed differently before confirmation, as an item line's may, and stays after confirmation (F-05). The number of sets may change after confirmation, as quantities may. Adding a set after confirmation takes the current catalogue price and contents.
5a. **Current prices in a draft (review P10-R1).** "Use current prices" gives a set its new catalogue price only while the catalogue set still holds exactly what the booking copied. A set whose contents changed keeps its copied contents and price, and is not counted as a price change: its price is for other contents. Staff remove it and add it again to take the new set.
5b. **An item first booked only through sets** has a copied price that charged nothing. When units of it are later booked singly, they take the item's current price, as a new line would, also after confirmation; from then on that price is agreed and stays.
5c. **A rental item that is in a set** can be archived but not deleted, like an item with history. A copy of a booking keeps an archived set, so the save names it ("This set is archived and cannot be added"), as for an archived item.
6. **Invoice.** A set prints as one line ("Set 1", quantity, price per set, total) with its name only. Its contents are not listed (the client, 2026-12-11; first built with the contents under the name, the way a plate lists its food). An item prints only for the units booked outside sets. The booking editor and the booking page still show the contents.
7. **Losses.** A lost or damaged unit is charged at its item's full replacement price, set or not (F-11). The set price is never split over its items.
8. **Reports.** "Equipment rented" counts every unit, sets included, but its "Rent agreed" shows only rent from units booked singly, and says so. Set rent stays in the equipment totals of the money reports.

## Consequences

- One migration (0004) adds three tables and one column. No existing row changes; `set_qty` is 0 for every existing line.
- The booking editor sends `sets: [{ setId, quantity, unitPriceCents }]` beside `rentals`. In `rentals`, `quantity` now means units booked singly. The main process merges both into the item lines.
- Known limits: an error about an item that comes from two sets points at the first set that brings it. `booking_sets` rows are written again on every save, so their ids are not stable; nothing may refer to them. The catalogue and booking set tables are not in `keyFigures` (the restore and migration count comparison), because a version 1 to 3 file has no such tables; the reconciliation checks (set units and rental totals) cover the booking copies.
- Answered by the client on 2026-12-11 (`docs/CLIENT_CONFIRMATIONS.md`, item 21): the invoice shows only the set name, and the set price stays as agreed once the customer says yes (point 5). Nothing is open with the client.
