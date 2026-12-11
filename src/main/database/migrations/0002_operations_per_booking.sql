-- The view v_booking_operations of 0001, read one booking at a time. Immutable once it
-- has run on a client database: fix mistakes with a new migration.
--
-- 0001 summed the lines and invoices of every booking before it could answer for one,
-- so opening or saving a single booking read the whole history. Here each figure is a
-- subquery on that booking's own rows (booking_items_by_booking, invoices_by_booking).
-- A status is worked out inside one aggregate over those rows, so it reads them once.
--
-- The columns, their order and every value are those of 0001. Each expression is the
-- 0001 expression with the summed figure written in place, and
-- tests/integration/migrations.test.js compares the two views row by row.
-- No table, index, trigger or row changes.

DROP VIEW v_booking_operations;

-- Operational statuses, derived and never stored. "Overdue" needs today's date, so
-- queries add it: out_qty > 0 AND return_date < :today.
CREATE VIEW v_booking_operations AS
SELECT
  b.id AS booking_id,
  EXISTS (SELECT 1 FROM booking_menus AS m WHERE m.booking_id = b.id) AS has_catering,
  EXISTS (SELECT 1 FROM booking_items AS bi WHERE bi.booking_id = b.id AND bi.quantity > 0) AS has_rental,
  (SELECT IFNULL(SUM(bi.quantity), 0) FROM booking_items AS bi WHERE bi.booking_id = b.id) AS booked_qty,
  (SELECT IFNULL(SUM(bi.dispatched_qty), 0) FROM booking_items AS bi WHERE bi.booking_id = b.id) AS dispatched_qty,
  (SELECT IFNULL(SUM(bi.returned_good_qty + bi.returned_damaged_qty + bi.lost_qty), 0)
     FROM booking_items AS bi WHERE bi.booking_id = b.id) AS settled_qty,
  (SELECT IFNULL(SUM(bi.out_qty), 0) FROM booking_items AS bi WHERE bi.booking_id = b.id) AS out_qty,
  -- Only a confirmed booking still has units to send (I-03, I-12).
  iif(b.status = 'confirmed',
      (SELECT IFNULL(SUM(bi.quantity) - SUM(bi.dispatched_qty), 0) FROM booking_items AS bi WHERE bi.booking_id = b.id),
      0) AS remaining_qty,
  (SELECT IFNULL(SUM(a.id IS NULL), 0)
     FROM invoices AS i LEFT JOIN invoice_adjustments AS a ON a.invoice_id = i.id AND a.type = 'void'
     WHERE i.booking_id = b.id) AS active_invoice_count,
  (SELECT IFNULL(SUM(iif(a.id IS NULL, i.total_cents, 0)), 0)
     FROM invoices AS i LEFT JOIN invoice_adjustments AS a ON a.invoice_id = i.id AND a.type = 'void'
     WHERE i.booking_id = b.id) AS billed_cents,
  CASE
    WHEN b.status = 'confirmed' AND (b.ingredients_ordered_at IS NOT NULL OR b.cooking_started_at IS NOT NULL
         OR b.served_at IS NOT NULL
         OR (SELECT IFNULL(SUM(bi.dispatched_qty), 0) FROM booking_items AS bi WHERE bi.booking_id = b.id) > 0)
      THEN 'in_progress'
    ELSE b.status
  END AS display_status,
  CASE
    WHEN NOT EXISTS (SELECT 1 FROM booking_menus AS m WHERE m.booking_id = b.id) THEN 'not_applicable'
    WHEN b.served_at IS NOT NULL THEN 'served'
    WHEN b.ingredients_ordered_at IS NOT NULL OR b.cooking_started_at IS NOT NULL THEN 'preparing'
    ELSE 'pending'
  END AS catering_status,
  (SELECT CASE
       WHEN IFNULL(SUM(bi.quantity > 0), 0) = 0 THEN 'not_applicable'
       WHEN IFNULL(SUM(bi.dispatched_qty), 0) = 0 AND b.status <> 'cancelled' THEN 'not_dispatched'
       WHEN IFNULL(SUM(bi.out_qty), 0) = 0
            AND iif(b.status = 'confirmed', IFNULL(SUM(bi.quantity) - SUM(bi.dispatched_qty), 0), 0) = 0 THEN 'closed'
       WHEN IFNULL(SUM(bi.returned_good_qty + bi.returned_damaged_qty + bi.lost_qty), 0) > 0 THEN 'partly_returned'
       WHEN iif(b.status = 'confirmed', IFNULL(SUM(bi.quantity) - SUM(bi.dispatched_qty), 0), 0) > 0 THEN 'partly_out'
       ELSE 'out'
     END
     FROM booking_items AS bi WHERE bi.booking_id = b.id) AS rental_status,
  (SELECT CASE
       WHEN COUNT(*) = 0 THEN 'not_issued'
       WHEN IFNULL(SUM(a.id IS NULL), 0) = 0 THEN 'void'
       WHEN MAX(iif(a.id IS NULL AND i.kind = 'standard', i.booking_revision, NULL)) IS NOT b.revision THEN 'outdated'
       WHEN IFNULL(SUM(iif(a.id IS NULL, i.total_cents, 0)), 0)
            <> (SELECT v.billable_cents FROM v_booking_balances AS v WHERE v.booking_id = b.id) THEN 'outdated'
       ELSE 'issued'
     END
     FROM invoices AS i LEFT JOIN invoice_adjustments AS a ON a.invoice_id = i.id AND a.type = 'void'
     WHERE i.booking_id = b.id) AS invoice_status
FROM bookings AS b;
