# Lakshitha Catering & Event Rental Management System

Commercial desktop application built by TriVista Labs for Lakshitha Catering Service. It manages bookings, rental stock, catering menus, invoices, payments, expenses and backups. It holds real money, stock and customer records, so treat it as production software.

- Windows 11, one office computer, 2-3 non-technical staff. Core functions work fully offline.
- LKR, Asia/Colombo. English interface and invoices; English and Sinhala item and menu names.
- **Stack:** Electron, Node.js, SQLite through better-sqlite3, HTML/CSS/JavaScript, validated IPC, Electron `printToPDF`, ExcelJS, locally bundled fonts, electron-builder (NSIS installer).

## Requirements precedence

1. Explicit client answers (Q1-Q31). 2. System Requirements document. 3. Project Description. 4. Approved technical decisions. 5. Documented assumptions.

A client answer always beats a conflicting original assumption. Never invent client policy: check `docs/ai/PENDING_CONFIRMATIONS.md`, use its provisional approach, and cite the `PC` ID.

## Non-negotiable business rules

Full list with IDs: `docs/ai/BUSINESS_INVARIANTS.md`.

- Rental price is fixed per event. Days never change the charge.
- Stock is reserved when the customer confirms. Drafts reserve nothing, and an advance is never required.
- Availability is the pool minus peak simultaneous demand, not a sum of overlapping bookings.
- A shortage may be overridden explicitly and auditably. Physical stock never goes negative, override or not.
- Dispatches and returns may take several trips. Returns plus losses never exceed what was dispatched.
- Damaged or lost items are charged at full replacement price, once per incident.
- Money is integer cents. One shared formula calculates every outstanding balance.
- Booked prices and issued invoices never change when the catalogue does.
- Posted financial records are reversed, never edited or deleted. Invoices are not income; payments are.
- No refundable security deposits. Expenses are general business costs, not linked to events.

## Security

- Keep `contextIsolation` and `sandbox` on and `nodeIntegration` off. Never disable a protection to make development easier.
- The renderer reaches the main process only through named, schema-validated IPC methods with sender checks. Never expose raw `ipcRenderer`, SQL or filesystem access.
- Use parameterized SQL only. No plaintext passwords, hardcoded credentials, remote scripts or runtime CDN assets.
- **This repository is public.** Never add client documents, real customer data, price lists, databases, backups or secrets.

## Backup

- The local database is authoritative and never lives in a cloud-synced folder.
- Copy only verified snapshots to the synced folder; never raw-copy an open database.
- A backup feature is not done until a restore has been tested.

## Development rules

- Read the existing code before editing, and reuse what is there. Add a dependency only with a stated reason.
- Put business rules in main-process services, never only in the UI.
- Make stock and money operations transactional, with the audit entry in the same transaction.
- Run the relevant tests and report the real output. Never claim a check that was not run.
- Trace each feature to a question, requirement or approved enhancement. Record major technical choices as ADRs.
- Preserve client data in every migration, upgrade, test and script. Tests use isolated databases and synthetic data.
- Standards: `docs/ai/ENGINEERING_STANDARDS.md`. Gates: `docs/ai/QUALITY_GATES.md`.

## Delegation

- The main session is the lead coordinator. Pick the few specialists a task needs from `docs/ai/AGENT_SKILL_MATRIX.md`, and prefer these project agents to generic plugin agents.
- Brief each agent with the handoff template in `docs/ai/AGENT_ORCHESTRATION.md`. Agents do not see the conversation.
- Give each file one owner at a time. `database-engineer` owns the schema and migrations.
- Inspect important changes and rerun critical tests yourself before accepting a completion report.

## Git

The project owner handles Git. Do not commit, push, force-push, reset, discard or stash user changes, create remote repositories, or publish releases. Read-only Git commands are fine.

## Starting or resuming work

Do not rely on earlier conversations. Before substantial work, read `docs/PROJECT_STATUS.md` if it exists (it is created when development starts), the relevant architecture decisions, invariants and skill, the existing code, and the latest test results. Procedure: `docs/ai/CONTEXT_MANAGEMENT.md`. Client facts: `docs/ai/PROJECT_CONTEXT.md`.

## Commands

- `npm test`: unit and integration tests, each on its own temporary database. `npm run test:e2e`: Electron end-to-end tests (Playwright), with invented records only.
- `npm run lint`: ESLint, must be clean. `npm run audit:prod`: audit of the runtime dependencies.
- `npm run seed:dev`, then `npm run dev`: one invented year in `.dev-data`, opened with `--data-dir`. Never point either at the real data folder.
- `npm run pack`: unpacked Windows build in `dist/`. Then run the built program with `--self-test`, which checks the native module, migration, a save, a backup, an Excel file, the page protocol and isolation. `npm run dist`: NSIS installer.

A new operation is added in three places: the service, `src/main/ipc/*.ipc.js` (schema-validated), and the sorted list in `src/preload/preload.cjs`. `tests/integration/preload-contract.test.js` checks that they agree.
