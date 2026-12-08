---
name: testing-quality-assurance
description: Plans, writes, executes and reports tests for this application, covering unit, integration, Electron end-to-end, invariant, financial, offline, visual, backup-restore and Windows acceptance testing. Use when planning coverage, writing tests, reproducing a defect, checking regressions or judging whether evidence supports a completion claim.
---

# Testing and Quality Assurance

## Purpose
Find wrong stock, money and data-loss behaviour before the client does, and report honestly what has and has not been tested.

## When to use
Test planning, writing or running tests, defect reproduction, regression checks, phase exit and release.

## Scope and responsibilities
In: strategy, fixtures, test code, execution, evidence, defect reports.
Out: fixing production code, changing requirements, approving releases.

## Relevant requirements
SR 7: overlapping bookings, multi-trip dispatch and returns, instalments, damaged and lost charges, Sinhala on screen and on the bill, closing and restarting, and restoring a backup on another computer. Also Q1-Q31 validation through `requirements-engineering`.

## Required input
Acceptance criteria, invariant IDs, the domain skill's test cases, and the build or commit under test.

## Standards
**Levels**

| Level | Covers | Environment |
|---|---|---|
| Unit | Money, dates, availability, totals, plate price | Pure functions |
| Integration | Services, repositories, constraints, transactions, migrations | Temporary SQLite **file** for each test |
| IPC contract | Validation, sender check, error mapping | Main process with fakes |
| End-to-end | Main staff journeys | Electron with a temporary data directory |
| Visual | Screens and PDFs | Fixed data, size and scaling |
| Manual | Installer, printer, Sinhala reading, client acceptance | Named computer and date |

Put most tests at unit and integration level. Keep end-to-end tests few and valuable.

**Isolation.** The data directory must be passed in explicitly. The test harness refuses to run if it resolves to the real application data path. Never open, copy or modify a client database for testing.

**Determinism.** Inject the clock, IDs and paths. Use fixed seeds and print them. No sleeping: wait for conditions. Do not depend on test order, locale or the computer's timezone. Run date tests with at least UTC and Asia/Colombo as the system timezone.

**Synthetic data.** Invented names and numbers only, including Sinhala strings from `sinhala-localization`.

**Native module.** better-sqlite3 must match the runtime's ABI. A build for Electron does not load in plain Node.js. Choose one approach in Phase 0, such as running integration tests inside Electron's Node.js, and document the command. Never replace the database with a mock to avoid this.

**Assertions.** Assert exact cents and quantities, the stored rows and the audit entry, not only a success flag. For refused operations, also assert that **nothing changed**.

**Honest results.** Report the command, the counts and the failures, as printed. Not run is "not run". Skipped is "skipped", with a reason. Never weaken an assertion, delete a test, raise a tolerance or retry until green to obtain a pass. If the test is wrong, quote the requirement that proves it before changing it.

## Business rules and invariants
Every ID in `docs/ai/BUSINESS_INVARIANTS.md` has at least one automated test that would fail if the rule were broken. Name the ID in the test title.

## Workflow
1. Turn criteria into cases: normal, boundary, refused, interrupted, repeated.
2. Take the required cases from `.claude/skills/testing-quality-assurance/references/critical-test-matrix.md`.
3. Write the test and see it fail for the right reason. For a defect, reproduce it first.
4. Run the focused tests, then the affected suite, then the full suite at phase end.
5. Record evidence and report defects.

## Edge cases
Crash between commit and response; double submission; month, year and leap-day boundaries; midnight in Colombo against UTC; empty database and five years of data; quantities of zero, exact and one over; file locked by another program.

## Security considerations
Include hostile text, invalid IPC payloads and crafted backups. Keep real data and secrets out of fixtures, snapshots, screenshots and logs, because the repository is public.

## Testing requirements
The test suite is itself checked: break a critical rule on purpose in a scratch copy, confirm that a test fails, and discard the copy.

## Verification checklist
- [ ] Tests executed in this session, with output kept.
- [ ] Each acceptance criterion and touched invariant maps to a test.
- [ ] Refusal cases prove that state is unchanged.
- [ ] No skipped or flaky test hidden in the summary.
- [ ] Levels not covered are stated.

## Definition of done
Required cases pass with evidence, open defects have severities and owners, and the testing gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/testing-quality-assurance/references/critical-test-matrix.md`
- Case files in `inventory-management`, `rental-operations`, `financial-accounting`, `sinhala-localization` and `backup-disaster-recovery`

## Expected output
**Test report:** build tested, environment, commands, passed/failed/skipped/not run, failures with output, coverage against criteria, and remaining risk.
**Defect:** title, severity, steps, expected with source, actual with evidence, invariant affected, reproducible yes/no.
