# Module and IPC Contracts

Illustrations of the expected shape. Adapt names to the approved architecture.

## Service contract, written before the code

```text
Service:      bookings.confirm
Input:        { bookingId, expectedVersion, requestId, operator,
                override?: { reason } }
Transaction:  one IMMEDIATE transaction owned by bookings
Steps:        load draft -> check version -> check required fields
              -> compute availability per item (inventory service)
              -> if short and no override: fail with SHORTAGE
              -> set status, store override records, write audit entry
Result:       { bookingId, version, overrides: [...] }
Errors:       NOT_FOUND, STALE_VERSION, INVALID_STATE, VALIDATION, SHORTAGE
Invariants:   I-03, I-04, I-05, I-06, S-03
After commit: mark data changed so the backup scheduler can run
```

`SHORTAGE` carries `details: [{ itemId, requested, available, short, peakDate }]` so the screen can explain the conflict. The service recalculates on the second call. It never trusts availability figures sent by the renderer.

## IPC naming

Use `module:action` channels (`bookings:confirm`, `items:list`) and one preload function for each. The preload holds no logic:

```js
contextBridge.exposeInMainWorld('api', {
  bookings: {
    confirm: (input) => ipcRenderer.invoke('bookings:confirm', input),
  },
});
```

Register handlers through one wrapper, so that no handler can skip the sender check, payload validation or error mapping:

```js
handle('bookings:confirm', confirmBookingSchema, (input) => bookingService.confirm(input));
```

Main-to-renderer events, such as backup status, use a subscribe function that passes only the payload, never the IPC event object, and returns an unsubscribe function.

## Contract rules

- Send plain data: integers for cents, `YYYY-MM-DD` for business dates, ISO 8601 UTC for timestamps.
- Page or limit every list. Do not send whole tables for the renderer to filter.
- Return what the screen needs, already calculated. The renderer formats and does not compute totals.
- Change a contract, its schema, its handler and its callers together, under one owner.

## Idempotency

Payments, refunds, dispatches, returns and invoice issue carry a `requestId` created when the form opens. A unique constraint stores it. If the same ID arrives again, return the first result instead of creating a second record.

## ADR template

Save as `docs/architecture/decisions/NNNN-short-title.md`:

```text
# NNNN. Title
Status: Proposed | Accepted | Superseded by NNNN
Date:
Context: the problem, with the requirement or invariant IDs involved
Decision: what we will do
Alternatives: what else was considered, and why not
Consequences: what becomes easier, harder or risky
Verification: how we will know it works
```

Decisions expected in Phase 0: language and UI approach, module layout, validation library, test runner, data directory (needs PC-25), money and date representation, migration mechanism, and invoice correction model (PC-24).
