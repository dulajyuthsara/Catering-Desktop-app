-- A discount typed as a percentage (PC-27, answered by the client 2026-12-11). Immutable once
-- it has run on a client database: fix mistakes with a new migration.
--
-- Staff type a discount either in rupees or as a percentage. bookings.discount_cents stays
-- the one authoritative amount: the CHECK on contract_total_cents uses it, invoices copy it,
-- and the balance views never read the percentage. discount_bp only records that the amount
-- came from a percentage, in basis points (1000 = 10%), so that while the booking is a draft
-- the service can work the amount out again when the lines change. Once the booking is
-- confirmed the amount stays as it is, whatever the lines do later.
--
-- NULL means an amount typed in rupees, or no discount. A percentage is above 0% and at
-- most 100%; 0% is stored as NULL with discount_cents 0.
--
-- One new column and no other change. Every existing row gets NULL (an amount discount,
-- which is what every earlier version stored), so no amount or total changes.

-- SQLite tests this CHECK against every existing row when the column is added. Every
-- existing row gets NULL, which passes.
ALTER TABLE bookings ADD COLUMN discount_bp INTEGER
  CHECK (discount_bp IS NULL OR discount_bp BETWEEN 1 AND 10000);
