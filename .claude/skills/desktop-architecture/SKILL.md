---
name: desktop-architecture
description: Defines the Electron modular-monolith structure for this application, including main/preload/renderer boundaries, services and repositories, IPC contracts, error handling, offline operation, local file locations and ADRs. Use when adding a module, deciding where code belongs, designing a service or IPC method, or evaluating a dependency.
---

# Desktop Architecture

## Purpose
Give every module the same shape, so business rules live in one testable place and the app stays simple enough for a small team to maintain.

## When to use
Creating or restructuring a module, adding an IPC method, choosing a library, handling errors across processes, or writing an ADR.

## Scope and responsibilities
In: process boundaries, module layout, service and repository contracts, error model, file locations, ADRs.
Out: hardening detail (`electron-security`), schema (`sqlite-database`), packaging (`windows-deployment`).

## Relevant requirements
Offline on one Windows 11 computer (Q26, Q27); the SR section 2 stack; backups after changes without a server (Q28). There is no cloud backend, microservice, local web server or required network call.

## Required input
The feature's acceptance criteria, the invariants it touches, the existing module structure, and any ADRs in `docs/architecture/decisions/` (created in Phase 0).

## Standards
**Layers.** Dependencies point downward only:

```text
renderer (screens, no business rules)
  -> preload (one named function per IPC method)
    -> IPC handler (validate sender and payload, call one service, map errors)
      -> service (business rules, transaction boundary, audit entry)
        -> repository (SQL only)
          -> SQLite through better-sqlite3
domain (pure functions: money, dates, availability, totals) is used by services and has no I/O
```

- One module per business area: `customers`, `items`, `menu`, `bookings`, `rentals`, `invoices`, `payments`, `expenses`, `reports`, `backup`, `settings`. A module calls another through its service, never its repository or tables.
- A cross-module operation, such as confirming a booking and reserving stock, has one owning service that opens the transaction. Nested service calls join it.
- Calculations shared by screens, invoices and reports exist once, in `domain`.
- better-sqlite3 is synchronous. Keep queries short. Move work that visibly blocks the window, such as large exports, off the main thread only after measuring it.
- Validate twice for different reasons: the renderer for quick feedback, the service for correctness.

**Errors.** Services throw typed errors with a stable `code`. Handlers return `{ ok: true, data }` or `{ ok: false, error: { code, message, details } }`. Unexpected errors are logged locally with a reference ID, and the user sees plain language. Never swallow an error or return an empty list for a failed query.

**Files.** Resolve every path through one `paths` module based on Electron's `app.getPath`. Keep the database, logs, generated PDFs and assets in separate folders. The database location depends on PC-25: do not scatter assumptions about it.

**Dependencies.** Add one only if the platform or existing code cannot do the job reasonably. Record its purpose, maintenance state, licence, native-build impact and offline behaviour.

**Language and UI framework.** The baseline is plain HTML, CSS and JavaScript. TypeScript or a UI library needs an ADR and must agree with the development master prompt.

## Business rules and invariants
S-01 (offline), S-02 (renderer isolation), S-03 (atomic with audit), S-11 (dates). Rules enforced only in the renderer count as not enforced.

## Workflow
1. Read the acceptance criteria and list the invariants involved.
2. Find the owning module and look for existing services to reuse.
3. Define the service contract first: inputs, result, error codes, transaction, audit entry.
4. Define the IPC method as a thin wrapper around it.
5. Write an ADR if the choice is costly to reverse, adds a dependency, or changes a boundary.
6. Hand schema needs to `database-engineer`.

Examples and the ADR template: `.claude/skills/desktop-architecture/references/module-and-ipc-contracts.md`.

## Edge cases
- The app is opened twice: hold a single-instance lock and focus the existing window.
- Windows shuts down mid-operation: transactions keep data whole; do not depend on quit handlers for correctness.
- The computer sleeps or its date changes: recompute "today" on wake instead of caching it at startup.
- Double-clicked Save: disable the button, and make the operation idempotent with a request ID for payments, dispatches, returns and invoice issue.
- Two staff edit the same record in turn: detect stale edits with a version column.

## Security considerations
Every new IPC method widens the attack surface. Apply `.claude/skills/electron-security/SKILL.md` before adding one.

## Testing requirements
Pure unit tests for `domain`, service tests against a temporary SQLite file, contract tests for IPC validation and error mapping, and a check that the main flows run with networking disabled.

## Verification checklist
- [ ] No SQL outside repositories, and no business rule only in the renderer.
- [ ] Each multi-step change has one transaction owner.
- [ ] Errors carry codes; nothing is swallowed.
- [ ] No network call is needed for a core function.
- [ ] New dependencies and major choices are recorded.

## Definition of done
Boundaries hold, contracts are documented, and the architecture gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `docs/ai/ENGINEERING_STANDARDS.md`, `docs/ai/BUSINESS_INVARIANTS.md`
- `.claude/skills/desktop-architecture/references/module-and-ipc-contracts.md`

## Expected output
A module design or change with service and IPC contracts, error codes, transaction ownership, and an ADR where needed.
