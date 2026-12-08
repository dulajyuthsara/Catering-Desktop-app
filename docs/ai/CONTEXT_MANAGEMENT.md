# Context Management

A new session must be able to continue safely from the repository alone. If something matters tomorrow, write it in a file today.

## What loads, and when

| Layer | Content | Loaded |
|---|---|---|
| `CLAUDE.md` | Rules for every task | Automatically, for the main session and project agents |
| Skill descriptions | When to use each skill | Automatically, main session |
| Skill body | Specialist method | When invoked, or preloaded into an agent |
| Skill `references/` | Algorithms, cases, checklists | When read by path |
| `docs/ai/` | Facts, invariants, process | When the task needs them |
| Status, ADRs, traceability | Current state of development | At session start and during work |

Agents start with their own instructions, preloaded skills, `CLAUDE.md` and the brief. They do not receive the conversation or the lead's open files.

## Living documents

Create these when development starts, and not before they have content:

| File | Purpose | Updated |
|---|---|---|
| `docs/PROJECT_STATUS.md` | Where we are and what is next | End of every work session |
| `docs/REQUIREMENTS_TRACEABILITY.md` | Question to requirement, module, test, status | When criteria, tests or status change |
| `docs/architecture/decisions/NNNN-*.md` | Why costly choices were made | When a decision is proposed or approved |
| `docs/design/` | Design system and screen specifications | Before a screen is built |
| `docs/testing/` | Evidence records for gates | After gate runs |

The lead is the only writer of status and traceability.

## Status file template

```markdown
# Project Status
Last updated: YYYY-MM-DD HH:MM (Asia/Colombo)

## Current phase
## Next recommended action
One specific step, with files and IDs.

## In progress
| Task ID | Owner | Files owned | State | Remaining |

## Completed modules
| Module | Gates passed | Evidence |

## Remaining modules
## Known issues
| ID | Severity | Description | Owner |

## Blockers and pending client confirmations
PC IDs that affect current work only.

## Latest test results
Date, version or working-tree state, command, passed / failed / skipped / not run.

## Uncommitted work
What is in the working tree, and whether it is safe to commit.
```

Keep it to about one page. Replace old state, and let Git hold the history.

## Starting or resuming

1. Read `docs/PROJECT_STATUS.md`. If it does not exist, development has not started.
2. Run `git status` and `git log --oneline -10`. If they disagree with the status file, trust the files and correct the status.
3. Read the ADRs, invariants and `PC` items for the next task, then the relevant skill.
4. Read the existing code for that area.
5. Rerun the last relevant tests. Recorded results describe the past.
6. State the task, the owner of each file and the first step, then begin.

Treat a half-finished task as unverified: inspect it before building on it.

## Ending a session

1. Finish the current step, or return to a state that runs.
2. Run the relevant tests and record the real results, failures included.
3. Update status, traceability and ADRs. Write the next action so a stranger could take it.
4. Release file ownership, or list who still holds what.

Do the same before a long conversation is compacted.

## Spending context well

- Load the one or two skills the task needs.
- Use `Explore` for wide searches, so that only the answer returns.
- Give agents narrow tasks with exact paths, and ask for short reports.
- Link to a rule by ID and do not copy it. Copies drift apart.
- Use small vertical tasks that fit in one session.
- Do not repeat research that is already documented.

Never save context by skipping the invariants, the review or the tests for stock, money, security or recovery work.
