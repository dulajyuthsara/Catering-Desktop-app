# Agent Orchestration

## 1. Lead coordinator

The main Claude Code session leads. It understands the whole project, chooses agents, assigns files, controls order, integrates results, settles disagreements, verifies work, keeps status current and enforces the gates. Agents never delegate to each other; they recommend a next agent and the lead decides.

**Do the work directly** when it is small, touches one area and carries little risk. Each agent starts with no context, so delegation costs time and tokens. Delegate when the task needs a specialist's depth, an independent view, or a large amount of reading that the lead does not need to keep.

Prefer these project agents to generic plugin agents with similar names. The generic ones do not know the client's rules.

## 2. Phases

The groups are candidates and not a launch list. Two or three agents at a time is normal. A phase ends when its exit condition is met and recorded, not when the code exists.

| Phase | Candidates | Order | Exit condition |
|---|---|---|---|
| **0 Requirements and architecture** | requirements-analyst, principal-architect, database-engineer, ui-ux-designer | Criteria, then architecture and ADRs; then schema design and design system in parallel | ADRs approved, schema design reviewed, main flows specified, PC-25 asked |
| **1 Application foundation** | electron-engineer, database-engineer, frontend-engineer, security-auditor | Electron shell, then database setup and migrations, then app frame and components, then audit | Secure window, validated IPC, migrations, tests and an early packaged start with better-sqlite3 all work |
| **2 Inventory and catering** | inventory-engineer, catering-domain-engineer, frontend-engineer, qa-engineer | Money module first (financial-engineer), then item and menu services in parallel, then screens, then tests | Items, stock movements, menu and costing accepted; Sinhala works on screen |
| **3 Booking and rental** | inventory-engineer, catering-domain-engineer, database-engineer, frontend-engineer, qa-engineer | Customers and drafts, then availability, confirmation and override, then trips, returns and losses, then alerts | AV, OV, ST and RL cases pass; stock reconciles |
| **4 Financial** | financial-engineer, invoice-specialist, database-engineer, frontend-engineer, qa-engineer | Payments and balance, then invoices, then expenses, ledgers, reports and exports, then dashboard | FN and IN cases pass; screen, PDF, Excel and database agree |
| **5 Backup and recovery** | backup-recovery-engineer, database-engineer, security-auditor, qa-engineer | Snapshot and verify, then schedule and destinations, then restore, then failure tests | BK and RS cases pass; RS-02 done or scheduled |
| **6 Production hardening** | security-auditor, senior-code-reviewer, performance-engineer, qa-engineer | Reviews in parallel, then fixes by owners, then full regression | No open Critical or High finding |
| **7 Packaging and handover** | windows-release-engineer, technical-documentation-writer, qa-engineer, senior-code-reviewer | Package, clean-machine test, guides, acceptance | Release gate passes; client confirmations closed |

Two items run early on purpose. A packaged start with the native module happens in Phase 1, because finding that problem in Phase 7 would be costly. Until Phase 5 is finished, no real client data goes into the application.

For Phases 1-5, finish with `senior-code-reviewer` on stock, money, schema and recovery changes, and `requirements-analyst` on the questions covered.

## 3. Parallel work

**Safe in parallel:** read-only reviews of the same code, requirements analysis with architecture research, design documents with database design, documentation with test planning, and modules with no shared files.

**One owner at a time, never in parallel:**

| Shared resource | Owner |
|---|---|
| Schema and migrations | `database-engineer` |
| IPC wrapper, preload and contracts | `electron-engineer`, or one named agent per change |
| Service interfaces used by other modules | The module's owner |
| Money module and balance function | `financial-engineer` |
| Availability engine | `inventory-engineer` |
| Design tokens and shared components | `frontend-engineer` |
| Package manifest, lockfile, app configuration | Lead, or one named agent |
| `CLAUDE.md`, `.claude/`, `docs/ai/`, status documents | Lead |

Rules:

1. List allowed files for each agent before starting two implementers. If the lists overlap, run them in sequence.
2. Freeze a contract before two agents build on its two sides.
3. Two test runs must not share a data directory.
4. Worktree isolation needs the project owner's approval. It branches from the default branch by default, so uncommitted work would be missing, and nothing may be committed. Sequential work is the normal choice here.
5. Adding agents does not by itself improve the result.

## 4. Handoff

### Brief sent to the agent

```text
Task ID:
Assigned agent:
Objective:
Relevant requirements:
Relevant skills:
Required documents:
Allowed files:
Restricted files:
Dependencies:
Expected deliverables:
Acceptance criteria:
Required tests:
```

Write it for someone with no knowledge of the conversation. Give paths, IDs (`Q10`, `I-05`, `PC-20`) and decisions already made. Quote error output in full. For reviewers, include the changed files, the diff and the test output, because read-only agents cannot run Git or tests.

Task IDs use the phase and a number: `P3-04`.

### Completion report returned by the agent

```text
Task ID:
Completion status: complete | partial | blocked
Work performed:
Files inspected:
Files created:
Files modified:
Architectural decisions:
Tests executed:
Test results:
Issues discovered:
Remaining risks:
Pending decisions:
Recommended next steps:
```

Keep it short: results, evidence and open points, not a narrative. Write "none" instead of leaving a field out. Read-only agents state "No files were modified". Tests that were not run are reported as not run.

### Acceptance by the lead

1. Compare the files actually changed (`git status`, `git diff`) with the allowed list.
2. Read the important parts yourself: every stock, money, schema, IPC and restore change.
3. Rerun the critical tests yourself.
4. Check the criteria and the relevant gates.
5. Get an independent review where the matrix requires one.
6. Update the status, traceability and ADR status.

A claim without evidence is a claim. Send incomplete work back with the specific gap.

## 5. Disagreements

1. Settle facts with the source, the code or a test.
2. Client policy follows requirements precedence. If the sources are silent, use the `PC` approach.
3. Invariants beat convenience, speed and design.
4. The owner decides inside its domain. `principal-architect` advises across domains, and the lead decides.
5. Scope, cost, client policy and invariant changes go to the project owner.

## 6. Failed tasks

Read the actual error before retrying. After two failures for the same reason, change the approach: a smaller task, missing context, another specialist, or a question to the project owner. Never work around a failure by relaxing a rule, a test or a security setting.

## 7. Example

> **Task ID:** P3-04
> **Assigned agent:** inventory-engineer
> **Objective:** Confirm a draft booking, with availability check and shortage override.
> **Relevant requirements:** Q9, Q10, Q18; I-03 to I-06, S-03; PC-19, PC-20
> **Relevant skills:** preloaded
> **Required documents:** the booking ADR; `.claude/skills/inventory-management/references/availability-algorithm.md`
> **Allowed files:** the booking service, the availability module and their tests (give exact paths)
> **Restricted files:** migrations, preload, money module, renderer
> **Dependencies:** the schema from P3-01 is merged into the working tree
> **Expected deliverables:** service, tests, worked example
> **Acceptance criteria:** confirming with no payment reserves stock; a shortage returns quantities and the peak date and saves nothing; an override without a reason is refused; an override stores all audit fields
> **Required tests:** AV-01 to AV-18, OV-01 to OV-04, double submission, forced failure
