# 0003. Constraints and triggers guard stock and money
Status: Accepted
Date: 2026-12-08

**Context:** I-01, I-02, I-07, I-08, F-03, F-06, F-07, F-11. A mistake in one service must not be able to store an impossible state.

**Decision:** Stock balances change only through a trigger on `stock_movements`, and each movement type has a CHECK that fixes how units may move. Trip lines update their booking line by trigger, with CHECKs for "not more than booked" and "not more settled than sent". Posted records reject UPDATE and DELETE. `owned` is a generated column. Services still check first, to give staff a useful message.

**Alternatives:** Rules only in services. Simpler SQL, but nothing behind them.

**Consequences:** Some logic is in SQL and must be read there. Corrections are always new rows.

**Verification:** Tests that write directly to the tables and are refused, and the reconciliation queries in `database/integrity.js`.
