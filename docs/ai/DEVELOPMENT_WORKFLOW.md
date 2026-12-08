# Development Workflow

How one feature goes from request to accepted. Phases and delegation are in [AGENT_ORCHESTRATION.md](AGENT_ORCHESTRATION.md). Development starts only when the project owner supplies the development master prompt.

## Feature loop

| Step | Do | Result | Gate |
|---|---|---|---|
| 1. Orient | Follow the start procedure in [CONTEXT_MANAGEMENT.md](CONTEXT_MANAGEMENT.md) | Known state | |
| 2. Define | Classify the request; write criteria; check `PC` items | Trace rows and criteria | Requirements |
| 3. Design | Service contract, schema needs, screen specification; ADR if costly to reverse | Approved design | Architecture |
| 4. Prepare tests | List cases by ID; work out expected numbers by hand | Cases before code | |
| 5. Build | Schema, then domain functions, then service, IPC, screen | Working change | |
| 6. Prove | Focused tests, affected suite, then the real app | Output and screenshots | Database, Business logic, Testing |
| 7. Review | Independent reviewer from the matrix | Verdict | Security, UI/UX |
| 8. Fix | Owner fixes; reviewer or tests confirm | No Critical or High left | |
| 9. Record | Status, traceability, ADR status, evidence | Safe to resume | |

Build in thin vertical slices that staff could use, such as "add an item and see it in the list", not all services followed by all screens.

## Scale the process to the risk

| Change | Minimum |
|---|---|
| Text, spacing, documentation | Make it and check it |
| Screen change with no new rule | Steps 5, 6 and 9, plus a visual check |
| Normal feature | All steps |
| Stock, money, schema, restore, IPC | All steps, independent review and lead inspection, with no exceptions |

## Defects

1. Reproduce it and write down the input, the expected result with its source, and the actual result.
2. Add a test that fails for that reason.
3. Find the root cause. Search for the same mistake elsewhere.
4. Fix the cause, run the affected suite and keep the test.
5. If stored data may already be wrong, say so and plan a correction through normal audited entries. Do not edit client data directly.

## When the client answers a question

1. The project owner supplies the client's exact words.
2. Record them in the resolution log of [PENDING_CONFIRMATIONS.md](PENDING_CONFIRMATIONS.md) and update [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).
3. Search the code, tests and docs for the `PC` ID.
4. Update invariants only if the rule itself changed, with the owner's approval.
5. Change code and tests together, and remove the provisional marker.

## Stop and ask the project owner

- Client policy, scope, cost, schedule or invariants would change.
- A migration or script could lose data.
- A new external service, paid tool, plugin or MCP server is needed.
- Something would be published, sent or committed.
- Real client data would be needed.

For everything else, choose a sensible option, record it and continue.

## Git

The owner commits. At the end of a task, leave a clean, reviewable working tree, list the changed files and suggest a commit message if it helps. Never discard changes you did not make.
