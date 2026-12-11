# Implementation Plan

Date: 2026-12-08. Reader: TriVista Labs engineers who continue the project, and the project owner.

**What this is for.** The phases of the master prompt, the state of each one today, the gate that closes it, and what remains.

**Based on.** The files that exist under `src/`, `tests/`, `docs/` and the root, read on 2026-12-08 (not plans), `docs/PROJECT_STATUS.md`, section 37 of `Claude_Code_Master_Development_Prompt.md`, the phase table in `docs/ai/AGENT_ORCHESTRATION.md` section 2 and the gates in `docs/ai/QUALITY_GATES.md`. `docs/PROJECT_STATUS.md` was last updated before the screens were written, so where it disagrees with the files, the files are used here. I ran no tests. Test counts are the lead's.

**Two numberings.** The master prompt has phases 0 to 9. The agent table in `AGENT_ORCHESTRATION.md` groups them into phases 0 to 7, and `QUALITY_GATES.md` and `electron-builder.yml` use that grouping. This file uses the master prompt numbers and shows the grouped number in brackets.

**State words.** *Done* means built, covered by tests found in `tests/`, and no gap listed. *Built, gaps* means built but something in the gate is missing. *Not started* means nothing in the repository.

**The rule of every gate.** A gate passes only with evidence, and "not verified" is not a pass. "End of phase" needs the Requirements, Architecture, Database, Security, Business logic, UI/UX and Testing gates, and from the backup phase the Backup gate. The Release gate applies at packaging. Details and checklists are in `docs/ai/QUALITY_GATES.md`. No gate has been recorded as passed in the repository yet. No independent review has been done (`docs/PROJECT_STATUS.md`).

## Summary

| Master phase | Grouped | State |
|---|---|---|
| 0 Discovery and planning | 0 | Done, one review open |
| 1 Foundation | 1 | Built, gaps |
| 2 Core records | 2 | Built, gaps |
| 3 Booking engine | 3 | Built, gaps |
| 4 Rental operations | 3 | Built, gaps |
| 5 Financial operations | 4 | Built, gaps |
| 6 Dashboard and reporting | 4 | Built, gaps |
| 7 Backup and recovery | 5 | Built, gaps |
| 8 Production hardening | 6 | Not started |
| 9 Packaging and handover | 7 | Started (minimal) |

## Phase by phase

### Phase 0. Discovery and planning (grouped 0)

| | |
|---|---|
| Exists | Requirements and conflicts in `docs/ai/PROJECT_CONTEXT.md`. Invariants, open points, gates. `docs/SYSTEM_ARCHITECTURE.md`, `docs/UI_UX_DESIGN.md`, `docs/design/SCREENS.md`, ADRs 0001 to 0010. Now also `SRS`, `DATABASE_DESIGN`, `BUSINESS_RULES`, `IMPLEMENTATION_PLAN`, `CLIENT_CONFIRMATIONS`, `REQUIREMENTS_TRACEABILITY`, `TEST_PLAN` |
| Gate | ADRs approved, schema design reviewed, main flows specified, PC-25 asked |
| Open | Client validation (`.claude/skills/requirements-engineering/references/client-question-validation.md`) is not recorded. PC-25 was answered by the project owner on 2026-12-09 (one computer, one shared Windows account). ADR 0005 stands. `PROJECT_STATUS.md` and `SCREENS.md` are out of date (KI-01) |

### Phase 1. Application foundation (grouped 1)

| | |
|---|---|
| Exists | Electron shell, protected windows, validated IPC registry and preload (`src/main/app/`, `src/main/ipc/`), SQLite connection and migration runner (`src/main/database/`), `0001_initial.sql`, data folder rules and lock, technical log, close flow, recovery, notifications, single-instance and cross-account lock. Renderer: tokens, fonts, components, router, shell, setup, sign-in and recovery screens (`src/renderer/`) |
| Tests | `tests/unit/app-*.test.js`, `tests/integration/app-*.test.js`, `preload-contract.test.js`, `renderer-*.test.js` |
| Gate | Secure window, validated IPC, migrations, tests, and an early packaged start with better-sqlite3 |
| Open | **The packaged start has no record.** `dist\win-unpacked` exists on the development computer but I found no log of starting it. The setup, sign-in and recovery screens have no browser test that opens them (only the sign-in path in `admin.spec.js`) |

### Phase 2. Core business records (grouped 2)

| | |
|---|---|
| Exists | Categories, rental items, stock movements, customers, food menu, plate costing and saved plates: services, IPC and pages (`items/`, `customers/`, `menu/`, `costing/`) |
| Tests | `items.test.js`, `customers.test.js`, `menu.test.js`, `tests/unit/pricing.test.js`, `tests/e2e/menu.spec.js` |
| Gate | Items, stock movements, menu and costing accepted. Sinhala works on screen |
| Open | No import of the item list (PC-01). Sinhala on screen is tested for storage and search only. Review by a person who reads Sinhala is not done (TEST_PLAN M-05) |

### Phase 3. Booking engine (grouped 3)

| | |
|---|---|
| Exists | Drafts, confirmation, availability, shortage override, amendment, status moves, cancellation, calendar: `bookings.service.js`, `availability.service.js`, `domain/availability.js`, `booking-draft.js`, `booking-status.js`; pages `bookings/`, `calendar/` |
| Tests | `bookings.test.js`, `tests/unit/availability.test.js`, `tests/e2e/bookings.spec.js` |
| Gate | AV, OV and ST cases pass. Stock reconciles |
| Open | AV-12, AV-14 and ST-02 are not in any test title (check whether the case is covered under another name). Independent review of stock logic not done |

### Phase 4. Rental operations (grouped 3)

| | |
|---|---|
| Exists | Dispatch and return trips, missing, damaged and lost records, charges, waivers, recovery, corrections, dispatch note, alerts and Windows reminders: `rentals.service.js`, `alerts.service.js`, `app/notifications.js`; pages `rentals/` |
| Tests | `rentals.test.js`, `dashboard.test.js`, `app-notifications.test.js`, `tests/e2e/rentals.spec.js` |
| Gate | RL cases pass. Stock and money reconcile |
| Open | A real Windows notification has not been seen (M-06). PC-21 and PC-22 are provisional |

### Phase 5. Financial operations (grouped 4)

| | |
|---|---|
| Exists | Payments, refunds, reversals, credits; invoices with number, snapshot, void, revise, supplement; expenses with correction and reversal; documents (`src/main/documents/`: invoice, dispatch note, report, Excel); PDF and print (`src/main/app/printing.js`); pages `payments/`, `invoices/`, `expenses/`, `accounting/` |
| Tests | `payments.test.js`, `invoices.test.js`, `expenses.test.js`, `documents.test.js`, `tests/unit/documents-*.test.js`, `reports.test.js`, `tests/e2e/invoices.spec.js`, `expenses.spec.js`, `money.spec.js` |
| Gate | FN and IN cases pass. Screen, PDF, Excel and database agree |
| Open | **No real PDF or printer test.** Printing tests stub Electron. IN-07 has no ID in a title (covered as RS-06). FN-05 not found. Layout against the client's sample bill is not possible: the bill has not been received (PC-12). Real logo and business details not received (PC-10, PC-11). |

### Phase 6. Dashboard and reporting (grouped 4)

| | |
|---|---|
| Exists | Dashboard figures and charts, alerts, 17 reports, monthly summary, Excel export, activity log: `dashboard.service.js`, `reports.service.js`, `report-catalogue.js`, `activity.service.js`; pages `dashboard/`, `reports/`, `accounting/`, `activity/` |
| Tests | `dashboard.test.js`, `reports.test.js`, `activity.test.js`, `app-export.test.js`, `tests/e2e/overview.spec.js` |
| Gate | Same as phase 5 |
| Open | No performance measurement with a year of records. The status file says `seed:dev` makes one invented year, so the data to measure with exists |

### Phase 7. Backup and recovery (grouped 5)

| | |
|---|---|
| Exists | Snapshot, verification, schedule, destinations, retention, restore, safety copy, marker for invoice numbers, recovery screen, restore from the first setup screen: `src/main/backup/`, `ipc/backup.ipc.js`, `ipc/recovery.ipc.js`; pages `backup/`, `settings/backup-settings.js` |
| Tests | `backup.test.js`, `restore.test.js`, `app-runtime.test.js`, `app-startup.test.js`, `tests/e2e/admin.spec.js` |
| Gate | BK and RS cases pass. **RS-02 done or scheduled.** Backup gate: real restore performed, failure cases leave a good backup, status text claims only what was verified, restored on another computer before handover |
| Open | Restore on a second physical computer (M-09). A real USB drive and a real OneDrive or Google Drive folder (M-07, M-08). Encryption is a client decision (PC-26, KI-03). Screens for backup and settings were written late: confirm that `admin.spec.js` passes |

### Phase 8. Production hardening (grouped 6)

| | |
|---|---|
| Exists | Lead's mutation checks (21 of 21 and 10 of 10 defects caught, scripts not kept). ESLint clean (lead's run) |
| Gate | No open Critical or High finding |
| Remaining | Independent security review. Independent code review. Independent requirements review. Database review. Performance check. UI review with screenshots by someone other than the implementer. Offline run. Full regression with `npm test` and `npm run test:e2e` run again on the final tree. Fix findings |

### Phase 9. Packaging and handover (grouped 7)

| | |
|---|---|
| Exists | `electron-builder.yml`: NSIS, per-machine, `deleteAppDataOnUninstall: false`, fuses set, native module unpacked, desktop and Start menu shortcuts. `build/icon.ico` (16 to 256 px, from `app-icon.svg`). `build/installer.nsh` makes `%ProgramData%\Lakshitha Catering` and lets the Users group change it (ADR 0005). `npm run pack` and `npm run dist` scripts. A trial installer built on 2026-12-09 (unsigned, not yet installed). Runtime checks R-1, R-2, R-3 and R-5 passed on the trial build (`docs/PROJECT_STATUS.md`) |
| Gate | Release gate: verification level 3 on a clean Windows 11 machine, upgrade keeps every record, journeys offline, uninstall and reinstall keep data, "before deploy" confirmations closed or accepted in writing, Q1 to Q31 validated, signing state and limits documented, project owner approves |
| Remaining | Installer built from the final tree and installed on a clean machine. Upgrade test from a previous version. Signing decision (the installer shows a SmartScreen warning if unsigned). `appId` is `trivistalabs.lakshithacatering` (decided by the project owner on 2026-12-10). Windows finds the installed program by it for upgrades and uninstall. If it changes later, the next installer is treated as a different program and a second copy is installed beside the first. The records folder does not depend on it. Installation guide, user guide, backup and restore guide, administrator guide, client acceptance checklist, final handover report (none exist). Training (PD 7). Delivery date and price (PC-28) |

## Critical path to a first real use

1. Data folder fixed (ADR 0005, PC-25 answered on 2026-12-09). Done.
2. Get the lists and files that block real use: items, quantities, prices, replacement prices, menu, costs, logo, business details, sample bill (PC-01 to PC-12).
3. Run `npm test`, `npm run lint` and `npm run test:e2e` on the final tree. Record the output.
4. Independent reviews (Phase 8). Fix findings.
5. Icon, installer, clean-machine install (M-01, M-02).
6. Manual checks M-03 to M-16 in `docs/TEST_PLAN.md`. Restore on a second computer (M-09).
7. Go-live entries (PC-30, method confirmed on 2026-12-09), then client acceptance.
8. Per `AGENT_ORCHESTRATION.md`, no real client data goes into the program until the backup phase is finished and tested.

## Open decisions for the project owner

All PC items marked "Before deploy: Yes" in `docs/ai/PENDING_CONFIRMATIONS.md` that are still open. Code signing. (The `appId` was decided on 2026-12-10.) (PC-25, PC-27, PC-30 and PC-31 were answered on 2026-12-09.) Whether the user guide is written now or after the screens settle.
