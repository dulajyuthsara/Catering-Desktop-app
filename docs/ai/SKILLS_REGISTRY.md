# Skills Registry

16 project skills in `.claude/skills/<name>/SKILL.md`. Claude loads a skill when its description matches the task, or a person types `/<name>`. Agents get their main skills preloaded; see [AGENT_SKILL_MATRIX.md](AGENT_SKILL_MATRIX.md).

| Skill | Responsibility | Main sources | Supporting files |
|---|---|---|---|
| `requirements-engineering` | Classification, traceability, scope, Q1-Q31 validation | Q1-Q31 | `references/client-question-validation.md`, `scripts/extract_form_fields.py` |
| `desktop-architecture` | Process and module boundaries, contracts, errors, ADRs | Q26, Q27, SR 2, 3 | `references/module-and-ipc-contracts.md` |
| `electron-security` | Electron hardening, input trust, sensitive data | SR 5 | `references/security-review-checklist.md` |
| `sqlite-database` | Schema, constraints, transactions, migrations | SR 5, 6 | `references/review-and-migration-procedure.md` |
| `inventory-management` **critical** | Stock model, availability, overrides | Q3-Q5, Q9, Q10 | `references/availability-algorithm.md`, `references/inventory-test-cases.md` |
| `booking-management` | Customers, booking lifecycle, snapshots, statuses | Q6, Q10, Q21 | `references/status-model.md` |
| `rental-operations` | Trips, missing, damage, loss, alerts | Q11-Q14 | `references/lifecycle-scenarios.md` |
| `catering-menu-costing` | Menu, plate pricing, cost estimates | Q7, Q17, Q31 | None |
| `financial-accounting` **critical** | Payments, balances, expenses, ledgers, reports | Q18-Q25 | `references/worked-examples.md` |
| `invoice-generation` | Numbering, snapshots, A4 PDF, corrections | Q8, Q15-Q17 | None |
| `premium-ui-ux` | Design system, flows, wording, visual acceptance | SR 4.10, 5 | `references/design-foundation.md` |
| `sinhala-localization` | Sinhala entry, search, fonts, PDF, Excel | Q17 | `references/test-strings.md` |
| `backup-disaster-recovery` **critical** | Snapshots, scheduling, destinations, restore | Q28 | `references/backup-restore-procedures.md` |
| `testing-quality-assurance` | Strategy, isolation, evidence, defect reports | SR 7 | `references/critical-test-matrix.md` |
| `windows-deployment` | Packaging, installer, upgrade, verification levels | Q26, Q27, SR 5 | None |
| `code-quality-review` | Review method, severity, finding format | SR 5 | None |

## Where each rule lives

| Content | Single home |
|---|---|
| Client facts and conflicts | [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) |
| Rules that must always hold | [BUSINESS_INVARIANTS.md](BUSINESS_INVARIANTS.md) |
| Unanswered questions | [PENDING_CONFIRMATIONS.md](PENDING_CONFIRMATIONS.md) |
| Rules for every task | `CLAUDE.md` |
| How to do specialist work | The skill |
| Worked numbers and test cases | The skill's `references/` |
| Who does what, and in what order | [AGENT_ORCHESTRATION.md](AGENT_ORCHESTRATION.md) |

## Why 16 and not fewer

Three overlaps were considered and kept apart:

- **Inventory and rental operations:** one answers "can we promise it?" and the other "where is it?". Merging them invites the double-counting error this project most needs to avoid.
- **Financial accounting and invoices:** document rendering is irrelevant to ledger work, and preloading both everywhere would waste context.
- **Security and code review:** reviewers need the finding format without the Electron detail.

## Maintaining skills

- Keep `name` equal to the directory name, and `description` specific about **when** to use the skill.
- Keep `SKILL.md` well under 500 lines. Move long examples to `references/` and link them by path from the project root.
- Use supported frontmatter only. Project skills use just `name` and `description`.
- Do not set `disable-model-invocation: true` on a skill that an agent preloads, because it prevents preloading.
- Change a rule in its single home, then search for its ID to find dependents.
- After changes, run `claude plugin validate .claude/skills --strict`. It catches broken YAML but not misspelled field names, so check those by eye.
