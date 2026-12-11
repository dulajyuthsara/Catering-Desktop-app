# System Architecture

How the program is put together, and the contracts between its parts. Decisions and their reasons are in [architecture/decisions/](architecture/decisions/). Business rules are in [ai/BUSINESS_INVARIANTS.md](ai/BUSINESS_INVARIANTS.md).

## 1. Overview

One Windows program, one office computer, one SQLite file, no server. Every core function works without a network (S-01).

```mermaid
flowchart TB
  subgraph R[Renderer - sandboxed, no Node.js]
    P[Pages] --> K[Component kit]
    P --> A[window.api]
  end
  A --> PL[Preload: one named function per operation]
  PL --> B[IPC bridge: sender check]
  subgraph M[Main process]
    B --> G[Registry: strict schema, sign-in check, error mapping]
    G --> S[Services: business rules, transactions, audit]
    S --> D[Domain: pure calculations]
    S --> Q[Repositories: parameterized SQL]
    S --> X[Documents, exports]
    BK[Backup manager]
  end
  Q --> DB[(business.db)]
  BK --> DB
  BK --> F[Backup folders]
```

## 2. Source layout

| Path | Holds | May import |
|---|---|---|
| `src/shared/` | Money, dates, text, vocabularies. Runs in both processes | Nothing outside `shared` |
| `src/main/domain/` | Pure calculations: availability, pricing, status | `shared` |
| `src/main/database/` | Connection, migrations (schema version 5: migration 0005 adds the discount percentage), integrity checks | `domain/errors.js`, `shared` |
| `src/main/repositories/` | SQL, one file per area | `shared` |
| `src/main/services/` | Rules, transactions, audit entries | `domain`, its own repository, other services through the `services` object |
| `src/main/ipc/` | Schemas, and one line per operation | `fields.js`, `shared` |
| `src/main/backup/` | Snapshot, verification, schedule, retention, restore | `database`, `shared` |
| `src/main/documents/` | Invoice, quotation and dispatch note view models and HTML | `shared` |
| `src/main/app/` | Everything that touches Electron: paths, lock, windows, protocol, dialogs, printing, notifications | All of the above |
| `src/preload/preload.cjs` | The bridge | Electron only |
| `src/renderer/` | Interface | `shared`, its own files |

Only `src/main/main.js` and `src/main/app/` import `electron`. Everything else runs in plain Node, so the tests use the real code and a real database.

## 3. One operation, end to end

1. A page calls `window.api.bookings.confirm(input)`.
2. The preload sends it on the fixed channel `bookings:confirm`.
3. `app/ipc-bridge.js` refuses any sender that is not the top frame of the program's own window.
4. The registry checks setup and sign-in, then validates the payload with a strict schema.
5. The service opens one IMMEDIATE transaction with `context.write` or `context.once`, rechecks every rule, writes, and adds the audit entry.
6. The page receives `{ ok: true, data }`, or `{ ok: false, error: { code, message, details } }`. `message` is written for staff.

Rules for services:

- `context.write(fn)` for changes to an existing record. Send `version` and refuse a stale one.
- `context.once(action, input, fn)` for anything that creates a record (ADR 0009).
- `context.audit(...)` inside the same transaction (S-03).
- `context.nextNumber(sequence)` for references.
- `context.today()` for business dates and `context.timestamp()` for event times. Never `new Date()`.
- Nothing asynchronous inside a transaction.

## 4. Renderer contract

`window.api.<module>.<action>(input)` returns the result object above and never throws for an expected refusal.

`window.api.events.on(name, handler)` returns a function that stops listening:

| Event | Payload | Meaning |
|---|---|---|
| `data-changed` | none | Something was saved. Counters and badges may refresh |
| `backup-changed` | none | Backup status changed. Call `backup.status` |
| `day-changed` | `{ today }` | The business date moved on |
| `navigate` | `{ route }` | A notification was clicked. `route` is a program route such as `rentals/returns` |
| `close-requested` | none | The window is closing and the page has unsaved work. Answer with `app.allowClose` |

`app.setUnsaved({ unsaved })` tells the main process whether to ask before closing.

Files are served by the `app://` protocol, never from `file://`:

| Address | Serves |
|---|---|
| `app://ui/` | `src/renderer/` |
| `app://ui/shared/` | `src/shared/` |
| `app://ui/logo/<hash>` | A stored logo |
| `app://document/<token>` | A document held in memory, with a policy that allows no scripts |

## 5. Startup and data safety

```mermaid
flowchart TD
  A[Start] --> B{Another window open?}
  B -- yes --> B1[Show that window and stop]
  B -- no --> C[Resolve the data folder]
  C --> D{Usable, and not in a synced folder?}
  D -- no --> R[Recovery screen: explain]
  D -- yes --> E{Data lock free?}
  E -- no --> E1[Say who may be using it, and stop]
  E -- yes --> F{Database file exists?}
  F -- no, and never installed --> N[Create it, then first-run setup]
  F -- no, but marker exists --> R
  F -- yes --> G{Opens, and quick check passes?}
  G -- no --> R
  G -- yes --> H{Migration needed?}
  H -- yes --> I[Verified backup, then migrate]
  H -- no --> J[Open the program]
  I --> J
```

The data folder (ADR 0005) holds:

| File | Purpose |
|---|---|
| `business.db` with `-wal`, `-shm` | All records |
| `installation.json` | Shows that records existed here, so a missing database is reported and never replaced with an empty one (S-07) |
| `instance.lock.db` | Held while the program runs |
| `backups/` | Local backup files |
| `logs/` | Technical log without customer details |
| `temp/` | Work files, cleared at start |

## 6. Backup contract

`src/main/backup/index.js` exports `createBackupManager({ db, context, services, paths, appVersion, logger })` with:

| Member | Does |
|---|---|
| `start()` / `stop()` | Starts the schedule. Stops it and waits for the running backup |
| `noteChange()` | Called after each committed change |
| `run(trigger)` | Makes, verifies and copies one backup. Simultaneous calls share one run |
| `status()` | Last success per destination, last failure, whether changes are waiting |
| `history(filter)` | Pages of `backup_logs` |
| `available()` | Backup files found in the local and synced folders |

`src/main/backup/restore.js` works with the database closed, so it also serves the recovery screen:

| Function | Does |
|---|---|
| `inspectBackup(file, options)` | Verifies a file and returns its date, versions and key figures. Changes nothing |
| `restoreBackup(options)` | Safety copy, swap, migrate, check. On any failure the previous database is put back (S-09) |

The flow in `src/main/app/`: stop the manager, close the database, `restoreBackup`, open again, reload the window.

## 7. Documents

Invoices and dispatch notes are HTML built in the main process from a view model. Every value is escaped. The document is held in memory, shown in a sandboxed frame for preview, and printed from a hidden window with the same security settings. The preview, the print and the PDF come from the same HTML.

## 8. Security summary

| Control | Where |
|---|---|
| `contextIsolation` and `sandbox` on, `nodeIntegration` off, one window factory | `app/windows.js` |
| Navigation, new windows, webviews and permission requests refused | `app/windows.js` |
| Content security policy on every response. No inline or remote script | `app/protocol.js` |
| No HTML strings in the renderer | `h()` helper and ESLint |
| Strict schemas. The renderer never sends SQL, paths or HTML | `ipc/` |
| Parameterized SQL only | `repositories/` |
| Passwords hashed with scrypt | `security/passwords.js` |
| No network access needed, and requests to other addresses are blocked | `app/windows.js` |
