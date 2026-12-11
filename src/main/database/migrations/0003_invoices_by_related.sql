-- Finds the invoices that refer to an invoice. Immutable once it has run on a client
-- database: fix mistakes with a new migration.
--
-- The invoice list shows for each invoice the number of the invoice that replaced it
-- (replaced_by_number in invoices.repo.js). Without an index, every listed invoice read
-- every invoice in the file. Only revisions and supplementary invoices refer to another
-- invoice, so the index holds those rows only. A lookup `related_invoice_id = ?` implies
-- that it is not null, so SQLite can use this partial index for it.
-- No table, view, trigger or row changes.

CREATE INDEX invoices_by_related ON invoices (related_invoice_id) WHERE related_invoice_id IS NOT NULL;
