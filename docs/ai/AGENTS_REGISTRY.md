# Agents Registry

17 project agents in `.claude/agents/<name>.md`. Skill mapping, phases and reviews are in [AGENT_SKILL_MATRIX.md](AGENT_SKILL_MATRIX.md).

| Agent | Role | Model | Tools |
|---|---|---|---|
| `requirements-analyst` | Scope, criteria, Q1-Q31 validation | inherit | Read-only |
| `principal-architect` | Structure, contracts, ADRs | opus | Docs author |
| `electron-engineer` | Main process, preload, IPC, lifecycle | inherit | Implementer |
| `database-engineer` | Schema, migrations, repositories | opus | Implementer |
| `ui-ux-designer` | Design system, specifications, visual review | sonnet | Docs author |
| `frontend-engineer` | Renderer screens and components | sonnet | Implementer |
| `inventory-engineer` | Stock, availability, trips, booking lifecycle | opus | Implementer |
| `catering-domain-engineer` | Menu, plates, costing | inherit | Implementer |
| `financial-engineer` | Money, balances, ledgers, reports | opus | Implementer |
| `invoice-specialist` | Issue, numbering, PDF, print | inherit | Implementer |
| `backup-recovery-engineer` | Backup, restore, recovery | opus | Implementer |
| `security-auditor` | Security review | opus | Read-only |
| `qa-engineer` | Tests, execution, defects | sonnet | Implementer + PowerShell |
| `performance-engineer` | Measurement and diagnosis | sonnet | Measurer |
| `windows-release-engineer` | Packaging and release evidence | inherit | Implementer + PowerShell |
| `technical-documentation-writer` | Guides and handover | sonnet | Docs author |
| `senior-code-reviewer` | Independent review | opus | Read-only |

## Permission strategy

| Profile | Tools | Reason |
|---|---|---|
| Read-only | `Read, Grep, Glob` | Reviewers cannot alter what they judge. No shell, because a shell can write |
| Docs author | Read-only + `Write, Edit` | Produces documents; never runs anything |
| Measurer | Read-only + `Bash` | Must run the app to measure. "No edits" is an instruction here, not a technical limit |
| Implementer | Read-only + `Edit, Write, Bash` | Writes and tests code |
| + PowerShell | adds `PowerShell` | Windows installation and environment checks |

- **No agent sets `permissionMode`.** Each follows the session's permission rules, and none bypasses them.
- Tool lists cannot restrict paths. File ownership comes from the brief, and the lead checks it afterwards.
- No agent has the `Agent` tool, so delegation stays with the lead.
- No agent has the `Skill` tool. Main skills are preloaded; secondary skills are read by path. This also keeps unrelated plugin skills out of agent context.
- The Git prohibition is an instruction. To enforce it technically, the project owner could add `permissions.deny` rules to `.claude/settings.json`; see [INITIALIZATION_REPORT.md](INITIALIZATION_REPORT.md).

## Model strategy

| Setting | Used for | Reason |
|---|---|---|
| `opus` | Architecture, schema, inventory, finance, backup, security, final review | Mistakes are expensive and hard to see. Fixed so that a lighter main session cannot weaken them |
| `inherit` | Work that mixes judgement and implementation | Follows the session's model |
| `sonnet` | Screens, design documents, tests, measurement, writing | Strong enough, and the results are checked by tests or review |
| Built-in `Explore` | Finding files and repository questions | No custom agent needed |

Only aliases are used, so no version goes out of date. The lead may pass a stronger model for one unusually hard task. Do not choose a weaker model for stock, money, security or recovery to save tokens.

## Maintaining agents

Supported fields used: `name`, `description`, `tools`, `model`, `skills`.

After any change:

1. Run `claude plugin validate .claude/agents --strict`. It catches YAML that does not parse.
2. **Check field spelling yourself.** In version 2.1.332 the validator accepted a misspelled `toolz` field even with `--strict`. Claude Code ignores unknown fields, so that mistake would give a read-only reviewer every tool.
3. In a new session, ask the agent which tools and skills it has.
4. Update this file and the matrix.
