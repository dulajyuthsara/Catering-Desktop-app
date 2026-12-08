# Quality Gates

A gate passes only with evidence: test output, a reviewed file and line, a screenshot or a dated manual check. Results are **Pass**, **Fail**, **Not applicable** (with a reason) or **Not verified**. "Not verified" does not count as a pass.

**An open Critical or High failure blocks any claim that the system is ready for production.**

## Which gates apply

| Change | Requirements | Architecture | Database | Security | Business logic | UI/UX | Testing | Backup | Release |
|---|---|---|---|---|---|---|---|---|---|
| Stock, booking or money logic | x | x | if SQL | if IPC | x | | x | | |
| Schema or migration | x | x | x | | x | | x | x | |
| Window, preload or IPC | | x | | x | | | x | | |
| Screen | x | | | if it renders data | | x | x | | |
| Invoice or report | x | | | x | x | x | x | | |
| Backup or restore | x | x | x | x | | x | x | x | |
| Packaging | | | | x | | | x | x | x |
| End of phase | x | x | x | x | x | x | x | from Phase 5 | Phase 7 |

## Requirements
- [ ] Maps to a client answer, an SR or PD section, or an approved enhancement.
- [ ] Provisional behaviour cites its `PC` ID and is easy to change.
- [ ] Acceptance criteria were written before implementation and include refusals.
- [ ] No scope extension was added.

## Architecture
- [ ] Layers and module boundaries respected.
- [ ] Business rules enforced in main-process services.
- [ ] One transaction owner for each operation.
- [ ] Dependencies justified; major choices have an accepted ADR.
- [ ] Works offline.

## Database
- [ ] Each touched invariant has a constraint or a transactional check.
- [ ] Foreign keys are on, and the pragmas are read back.
- [ ] Migration tested on empty and populated databases and is non-destructive.
- [ ] `integrity_check` is `ok`, `foreign_key_check` is empty, totals reconcile.
- [ ] No path edits or deletes posted records.

## Security
- [ ] Isolation settings intact for every window.
- [ ] Each IPC method validates sender and payload, with negative tests.
- [ ] Parameterized SQL; stored text is escaped on screen and in PDFs.
- [ ] File access goes through controlled paths.
- [ ] No unexpected network use. No secrets or personal data in code, logs or repository.

## Business logic
- [ ] Relevant cases (AV, OV, ST, RL, FN, IN) pass with exact values.
- [ ] Boundary, refused, interrupted and repeated operations handled.
- [ ] Stock and money reconcile after the tests.
- [ ] The same figure is equal everywhere it appears.
- [ ] Independent review done for stock and money changes.

## UI/UX
- [ ] The main task works at 1366x768 and by keyboard.
- [ ] Follows tokens and components; all states present.
- [ ] Errors say what happened, whether data was saved and what to do.
- [ ] Sinhala renders correctly where names appear.
- [ ] Screenshots reviewed by someone other than the implementer.

## Testing
- [ ] Automated tests exist for the criteria and touched invariants.
- [ ] Tests were **executed** on this version, with command and output kept.
- [ ] No unexplained skipped or flaky tests, and no weakened assertions.
- [ ] No unresolved Critical or High regression.
- [ ] Only synthetic data and temporary directories used.

## Backup
- [ ] A snapshot taken during writes passes verification.
- [ ] A real restore was performed and reconciled.
- [ ] Failure scenarios leave a good backup and a usable database.
- [ ] Status text claims only what was verified.
- [ ] Before handover: restored on another computer (RS-02).

## Release
- [ ] Verification level 3 reached on a clean Windows 11 machine, with evidence.
- [ ] Upgrade from the previous version preserves every record.
- [ ] Core journeys work with the network disabled.
- [ ] Uninstall and reinstall keep business data.
- [ ] All "Before deploy" confirmations are closed or accepted in writing by the project owner.
- [ ] Q1-Q31 validation completed.
- [ ] Signing state and remaining limits documented.
- [ ] Project owner approved distribution.

## Gate record

```text
Gate:            Task or phase:        Date:
Version or working-tree state:
Result:          Pass | Fail | Not applicable | Not verified
Evidence:
Open issues and owners:
Checked by:
```
