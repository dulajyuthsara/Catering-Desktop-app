# Agent-Skill Matrix

**Primary** skills are preloaded through the agent's `skills` field. **Secondary** skills are read from `.claude/skills/<name>/SKILL.md` only when the task needs them.

## Skills and phases

| Agent | Primary | Secondary | Phases |
|---|---|---|---|
| `requirements-analyst` | requirements-engineering | Domain skill in question | 0, and each phase exit |
| `principal-architect` | desktop-architecture, sqlite-database, electron-security, code-quality-review | backup-disaster-recovery | 0, then on demand |
| `electron-engineer` | desktop-architecture, electron-security, windows-deployment | testing-quality-assurance | 1, then on demand |
| `database-engineer` | sqlite-database, inventory-management, financial-accounting | rental-operations, backup-disaster-recovery | 0, 1, 3, 4, 5 |
| `ui-ux-designer` | premium-ui-ux, sinhala-localization | booking-management, invoice-generation | 0, then reviews in 1-4 |
| `frontend-engineer` | premium-ui-ux, desktop-architecture, sinhala-localization | Domain skill of the screen, electron-security | 1-5 |
| `inventory-engineer` | inventory-management, booking-management, rental-operations, sqlite-database | financial-accounting | 2, 3 |
| `catering-domain-engineer` | catering-menu-costing, booking-management, financial-accounting | sinhala-localization | 2, 3 |
| `financial-engineer` | financial-accounting, sqlite-database, invoice-generation | rental-operations | 4, and money reviews in 2-3 |
| `invoice-specialist` | invoice-generation, sinhala-localization, financial-accounting | electron-security | 4 |
| `backup-recovery-engineer` | backup-disaster-recovery, sqlite-database, windows-deployment | electron-security | 5 |
| `security-auditor` | electron-security, sqlite-database, backup-disaster-recovery, code-quality-review | windows-deployment | 1, 5, 6 |
| `qa-engineer` | testing-quality-assurance, inventory-management, financial-accounting, backup-disaster-recovery | rental-operations, sinhala-localization | 2-7 |
| `performance-engineer` | sqlite-database, desktop-architecture, code-quality-review | premium-ui-ux | 6 |
| `windows-release-engineer` | windows-deployment, desktop-architecture, backup-disaster-recovery | electron-security | 7, and an early packaging check in 1 |
| `technical-documentation-writer` | requirements-engineering, windows-deployment, backup-disaster-recovery | Skill of the documented feature | 7 |
| `senior-code-reviewer` | code-quality-review, desktop-architecture, testing-quality-assurance | Domain skill under review | End of 1-5, 6, 7 |

## Responsibilities, dependencies and invocation

| Agent | Implements | Reviews | Needs first | Invoke when |
|---|---|---|---|---|
| `requirements-analyst` | Nothing | Scope, criteria, Q1-Q31 | Feature or question | Scope is unclear, or a phase ends |
| `principal-architect` | ADRs, architecture docs | Designs, boundaries | Classified requirements | A choice is costly to reverse or crosses modules |
| `electron-engineer` | Desktop infrastructure, IPC wrapper | IPC use by others | Accepted ADRs | Work is in main, preload or lifecycle |
| `database-engineer` | Schema, migrations, repositories | All SQL | Service contract | Any table, constraint or query changes |
| `ui-ux-designer` | Design docs | Screens and bill layout | Criteria, screenshots | A new flow is needed or a screen is ready |
| `frontend-engineer` | Renderer | None | Specification, IPC contract | Both inputs are stable |
| `inventory-engineer` | Stock, trips, customer and booking services | Stock figures elsewhere | Schema | Any quantity is affected |
| `catering-domain-engineer` | Menu, plate and costing services | Catering content on screens | Schema, money module | Menu or plates are affected |
| `financial-engineer` | Money module, payments, expenses, report and dashboard figures | All money handling | Schema, booking charges | Any amount is recorded or reported |
| `invoice-specialist` | Issue, templates, PDF | Printed output | Balance function, settings | A bill is produced or corrected |
| `backup-recovery-engineer` | Backup and restore | Data-location choices | Path and database modules | Data is copied, moved or restored |
| `security-auditor` | Nothing | Trust boundaries | Finished change | IPC, files, HTML, dependencies or backups change |
| `qa-engineer` | Tests | Acceptance evidence | Criteria, runnable build | A task claims completion |
| `performance-engineer` | Nothing | Speed and memory | Realistic data | Something is measured as slow, or in Phase 6 |
| `windows-release-engineer` | Packaging | Install behaviour | Passing build | Packaging changes or a release is prepared |
| `technical-documentation-writer` | Guides | Wording against behaviour | Accepted features | A feature is verified |
| `senior-code-reviewer` | Nothing | Substantial changes | Diff, criteria, test output | Before accepting critical work |

Permission boundaries for each agent are in [AGENTS_REGISTRY.md](AGENTS_REGISTRY.md).

## Every critical domain has an owner and an independent review

| Domain | Owner | Independent review | Proof |
|---|---|---|---|
| Availability and stock | `inventory-engineer` | `senior-code-reviewer` | `qa-engineer`: AV, OV, ST |
| Trips and losses | `inventory-engineer` | `senior-code-reviewer` | `qa-engineer`: RL |
| Booking lifecycle and customers | `inventory-engineer` | `senior-code-reviewer` | `qa-engineer`: transitions |
| Menu and costing | `catering-domain-engineer` | `financial-engineer` | `qa-engineer`: worked example |
| Money and reports | `financial-engineer` | `senior-code-reviewer` | `qa-engineer`: FN, reconciliation |
| Invoices | `invoice-specialist` | `financial-engineer`, `ui-ux-designer` | `qa-engineer`: IN |
| Schema and migrations | `database-engineer` | `senior-code-reviewer` | `qa-engineer`: migration cases |
| Desktop and IPC | `electron-engineer` | `security-auditor` | `qa-engineer`: IPC contract |
| Interface | `frontend-engineer` | `ui-ux-designer` | Screenshots, `qa-engineer` |
| Backup and restore | `backup-recovery-engineer` | `security-auditor` | `qa-engineer`: BK, RS |
| Packaging | `windows-release-engineer` | `senior-code-reviewer` | `qa-engineer` on a clean machine |
| Documentation | `technical-documentation-writer` | `requirements-analyst` | `qa-engineer` follows the steps |

## Deliberate overlaps

- **Two agents know accounting** (`financial-engineer`, `invoice-specialist`). Only the first owns the formula.
- **Two agents touch bookings.** `inventory-engineer` owns the booking service files. `catering-domain-engineer` owns catering lines and status, and requests changes to shared booking files.
- **Two reviewers.** `security-auditor` looks for abuse and exposure, and `senior-code-reviewer` for wrong behaviour. Use both only where both risks exist.
