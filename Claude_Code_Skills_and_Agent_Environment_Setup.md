# MASTER PROMPT
# AI ENGINEERING ENVIRONMENT INITIALIZATION
## Lakshitha Catering & Event Rental Management System
### TriVista Labs

## 1. ROLE

Act as an expert AI agent architect, senior prompt engineer, principal software architect, and Claude Code workflow optimization specialist.

Your current responsibility is NOT to develop the application.

Your responsibility is to establish a complete, project-specific AI engineering environment that will be used throughout the subsequent development of a production-ready commercial desktop application.

Design and create specialized Claude Code skills, custom subagents, persistent project instructions, agent coordination strategies, engineering standards, and quality assurance workflows.

The resulting environment must allow Claude Code to operate as a coordinated senior software engineering team throughout the project's entire lifecycle.

This is a real commercial software project developed by TriVista Labs for Lakshitha Catering Service.

Prioritize correctness, maintainability, context efficiency, security, engineering quality, and business requirements.

Do not create generic AI personalities or superficial skills.

Every skill and agent must provide measurable value to the actual project.

---

## 2. CURRENT TASK BOUNDARY

This session is exclusively for AI development environment preparation.

You are authorized to:

- Inspect the current repository.
- Read and analyze the client requirement documents.
- Inspect existing Claude Code configurations.
- Create project-specific skills.
- Create custom subagent definitions.
- Create persistent project instructions.
- Create agent coordination documentation.
- Create engineering standards and quality checklists.
- Validate the generated configuration.

You are NOT authorized to:

- Start application implementation.
- Scaffold the Electron application.
- Create application source code.
- Install application dependencies.
- Initialize the production database.
- Create production database migrations.
- Modify existing application functionality.
- Delete existing files.
- Commit or push changes to GitHub.
- Modify global Claude Code settings.
- Install third-party plugins or MCP servers without approval.
- Disable security restrictions or bypass permission prompts.

Do not proceed into application development after completing this task.

Wait for the separate master development prompt.

---

## 3. PROJECT CONTEXT

Project name:

Lakshitha Catering & Event Rental Management System

Development company:

TriVista Labs

Client:

Lakshitha Catering Service

Application characteristics:

- Windows 11 desktop application.
- Installed on one office computer.
- Used by approximately two to three staff members.
- Fully offline core functionality.
- Local SQLite database.
- Optional internet connectivity for cloud backup synchronization.
- Sri Lankan business context.
- LKR currency.
- Asia/Colombo business timezone.
- English application interface and invoices.
- English and Sinhala item and menu names.
- Professional, commercial-quality UI/UX.

The system will manage:

- Customers.
- Catering orders.
- Rental bookings.
- Equipment categories.
- Rental inventory.
- Date-based equipment availability.
- Food menus.
- Menu costing.
- Booking confirmations.
- Multi-trip equipment dispatch.
- Partial and multiple equipment returns.
- Missing, damaged and lost items.
- Return reminders.
- Professional PDF invoices.
- Advances and instalment payments.
- Expenses.
- Basic accounting records.
- Financial reports.
- Excel and PDF exports.
- Automatic backups.
- Cloud-synced backup copies.
- Database restoration.
- Windows installation and upgrades.

The system will manage real business records, money, inventory, and customer information.

It must not be treated as a prototype or academic project.

---

## 4. READ AND ANALYZE ALL PROJECT DOCUMENTS

Locate and thoroughly inspect the following files:

- `docs/client/Client_Questions_Fillable.pdf`
- `docs/client/Project_Description.pdf`
- `docs/client/System_Requirements_and_Tech_Stack.pdf`

If the files are located elsewhere, search the current repository for them.

The client questionnaire is a fillable PDF.

Extract the actual PDF form field values, including all 31 client answers.

Do not assume that visually empty fields mean the client has not provided answers.

Establish requirements precedence:

1. Explicit client answers.
2. System Requirements and Tech Stack document.
3. Original Project Description.
4. Approved technical decisions.
5. Clearly documented implementation assumptions.

Identify:

- Confirmed requirements.
- Business rules.
- Technical constraints.
- Conflicting requirements.
- Unconfirmed requirements.
- Scope extensions.
- Security requirements.
- Operational risks.
- Business-critical calculations.
- Testing requirements.

Create a concise source-grounded reference document:

`docs/ai/PROJECT_CONTEXT.md`

All agents and skills must refer to this document where relevant.

Do not silently invent missing client policies.

---

## 5. VERIFY CLAUDE CODE CONFIGURATION STANDARDS

Before generating any configuration, verify the officially supported Claude Code skill and custom subagent formats.

Use official Anthropic documentation and the installed Claude Code version.

Relevant documentation:

- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/settings

Check:

- Supported skill directory structures.
- Supported SKILL.md frontmatter fields.
- Supported subagent frontmatter fields.
- Agent tool restrictions.
- Agent skill preloading.
- Skill invocation behavior.
- Project-level configuration.
- Model selection.
- Agent isolation.
- Permission behavior.
- Configuration discovery.

Do not invent unsupported configuration fields, tool names, hooks, or model identifiers.

Prefer stable, officially supported features.

Do not depend on experimental agent-team functionality unless it is available, genuinely needed, and separately approved.

If official documentation cannot be accessed, inspect available local documentation and clearly report any remaining uncertainty.

---

## 6. REQUIRED PROJECT STRUCTURE

Create a project-local configuration structure similar to:

```text
project-root/
│
├── CLAUDE.md
│
├── .claude/
│   │
│   ├── skills/
│   │   ├── requirements-engineering/
│   │   │   └── SKILL.md
│   │   ├── desktop-architecture/
│   │   │   └── SKILL.md
│   │   ├── electron-security/
│   │   │   └── SKILL.md
│   │   ├── sqlite-database/
│   │   │   └── SKILL.md
│   │   ├── inventory-management/
│   │   │   └── SKILL.md
│   │   ├── booking-management/
│   │   │   └── SKILL.md
│   │   ├── rental-operations/
│   │   │   └── SKILL.md
│   │   ├── catering-menu-costing/
│   │   │   └── SKILL.md
│   │   ├── financial-accounting/
│   │   │   └── SKILL.md
│   │   ├── invoice-generation/
│   │   │   └── SKILL.md
│   │   ├── premium-ui-ux/
│   │   │   └── SKILL.md
│   │   ├── sinhala-localization/
│   │   │   └── SKILL.md
│   │   ├── backup-disaster-recovery/
│   │   │   └── SKILL.md
│   │   ├── testing-quality-assurance/
│   │   │   └── SKILL.md
│   │   ├── windows-deployment/
│   │   │   └── SKILL.md
│   │   └── code-quality-review/
│   │       └── SKILL.md
│   │
│   └── agents/
│       ├── requirements-analyst.md
│       ├── principal-architect.md
│       ├── electron-engineer.md
│       ├── database-engineer.md
│       ├── ui-ux-designer.md
│       ├── frontend-engineer.md
│       ├── inventory-engineer.md
│       ├── catering-domain-engineer.md
│       ├── financial-engineer.md
│       ├── invoice-specialist.md
│       ├── backup-recovery-engineer.md
│       ├── security-auditor.md
│       ├── qa-engineer.md
│       ├── performance-engineer.md
│       ├── windows-release-engineer.md
│       ├── technical-documentation-writer.md
│       └── senior-code-reviewer.md
│
└── docs/
    ├── client/
    └── ai/
        ├── PROJECT_CONTEXT.md
        ├── SKILLS_REGISTRY.md
        ├── AGENTS_REGISTRY.md
        ├── AGENT_SKILL_MATRIX.md
        ├── AGENT_ORCHESTRATION.md
        ├── ENGINEERING_STANDARDS.md
        ├── BUSINESS_INVARIANTS.md
        ├── QUALITY_GATES.md
        ├── DEVELOPMENT_WORKFLOW.md
        ├── CONTEXT_MANAGEMENT.md
        ├── PENDING_CONFIRMATIONS.md
        └── INITIALIZATION_REPORT.md
```

This is the recommended baseline.

Consolidate overlapping skills or agents if doing so materially improves maintainability and context efficiency.

Document the justification for any consolidation or additional configuration.

Do not create unnecessary empty files.

---

## 7. SKILL AUTHORING STANDARDS

Create actual, usable SKILL.md files using the officially supported structure.

Example:

```yaml
---
name: inventory-management
description: Implements and reviews rental inventory, date-based stock availability, stock reservations, physical stock movements, shortage overrides, and equipment availability calculations.
---
```

The skill body must contain actionable engineering instructions.

For every skill, define:

1. Purpose.
2. When the skill should be used.
3. Scope and responsibilities.
4. Relevant project requirements.
5. Required input and context.
6. Technical implementation standards.
7. Business rules and invariants.
8. Recommended implementation workflow.
9. Common edge cases.
10. Security considerations.
11. Testing requirements.
12. Verification checklist.
13. Definition of done.
14. Relevant reference documents.
15. Expected output.

Do not simply repeat the project requirements document.

Translate the requirements into actionable engineering procedures.

Use supporting reference files when a skill needs extensive examples, algorithms, technical documentation, or test cases.

For example:

```text
inventory-management/
├── SKILL.md
└── references/
    ├── availability-algorithm.md
    ├── stock-invariants.md
    └── inventory-test-cases.md
```

Use progressive disclosure.

Keep the main SKILL.md focused and reasonably concise. Place long technical material into supporting files that can be read when required.

Do not preload every skill into every agent.

Avoid duplicated instructions across skill files.

Place universal, non-negotiable rules in CLAUDE.md and detailed specialist workflows in the relevant skills.

---

## 8. REQUIREMENTS ENGINEERING SKILL

Create:

`.claude/skills/requirements-engineering/SKILL.md`

The skill must specialize in:

- Requirements extraction.
- Fillable PDF form extraction.
- Client questionnaire analysis.
- Functional and non-functional requirements.
- Requirements traceability.
- Business rule validation.
- Acceptance criteria.
- Scope management.
- Conflict resolution.
- Risk identification.
- Pending client confirmations.

It must ensure that explicit client answers override conflicting assumptions in the original project description.

It must distinguish confirmed requirements from engineering recommendations.

It must prevent scope creep and undocumented assumptions.

Include procedures for validating the implementation against client questions Q1–Q31.

---

## 9. DESKTOP ARCHITECTURE SKILL

Create:

`.claude/skills/desktop-architecture/SKILL.md`

Specialize in:

- Electron application architecture.
- Node.js business logic.
- Main, preload and renderer process separation.
- Modular monolithic architecture.
- Repository and service patterns.
- Dependency management.
- Secure IPC contracts.
- Error handling.
- Offline-first operation.
- Local file management.
- Architectural decision records.

Technology baseline:

- Electron.
- Node.js.
- SQLite.
- better-sqlite3.
- HTML, CSS and JavaScript.
- Electron printToPDF.
- ExcelJS.
- electron-builder.
- Locally bundled assets.

Consider TypeScript or other frontend improvements only when justified and consistent with the subsequent development prompt.

Do not introduce a cloud-hosted backend, unnecessary microservices, or mandatory internet connectivity.

---

## 10. ELECTRON SECURITY SKILL

Create:

`.claude/skills/electron-security/SKILL.md`

Specialize in:

- Context isolation.
- Renderer sandboxing.
- Secure preload APIs.
- Restricted IPC channels.
- IPC sender validation.
- Payload schema validation.
- Content Security Policy.
- Navigation restrictions.
- Stored XSS prevention.
- SQL injection prevention.
- Safe filesystem access.
- Dependency security.
- Sensitive information handling.
- Local database protection.

Explicitly prohibit:

- Exposing raw ipcRenderer APIs.
- Exposing unrestricted Node.js capabilities to the renderer.
- Arbitrary SQL execution from the renderer.
- Disabling security features to simplify development.
- Plaintext password storage.
- Hardcoded production credentials.
- Remote scripts required for offline functionality.

Include a detailed Electron security review checklist.

---

## 11. SQLITE DATABASE SKILL

Create:

`.claude/skills/sqlite-database/SKILL.md`

Specialize in:

- Relational database modeling.
- SQLite schema design.
- Database normalization.
- better-sqlite3 usage.
- Foreign key constraints.
- Unique constraints.
- Check constraints.
- Indexing.
- Query optimization.
- ACID transactions.
- WAL configuration.
- Busy timeout handling.
- Versioned migrations.
- Historical record preservation.
- Database integrity verification.
- Safe database upgrades.
- Backup-compatible data storage.

Important rules:

- Represent money using integer minor units or another exact representation.
- Never permit negative physical stock.
- Maintain atomic financial and inventory operations.
- Preserve historical booking prices and costs.
- Never silently delete financial records.
- Use parameterized queries.
- Never synchronize the active database file through a cloud-synced folder.
- Never automatically replace a damaged database with an empty database.

Include database review and migration verification procedures.

---

## 12. INVENTORY MANAGEMENT SKILL

Create:

`.claude/skills/inventory-management/SKILL.md`

This is a business-critical skill.

Specialize in:

- Rental stock.
- Physical stock movements.
- Serviceable stock.
- Stock reservations.
- Date-range availability.
- Peak simultaneous rental demand.
- Overlapping bookings.
- Shortage warnings.
- Auditable owner overrides.
- Overdue equipment.
- Damaged equipment.
- Lost equipment.
- Stock adjustment history.

Enforce the client's actual business rules:

- Rental items are reserved when customers confirm bookings.
- Advance payments are not required for reservation.
- Draft quotations do not reserve equipment.
- Rental prices are fixed per event.
- Additional rental days do not automatically increase charges.
- The owner may explicitly override a booking shortage.
- A shortage override must never permit negative physical stock.

Include:

- Availability calculation procedures.
- Date boundary assumptions.
- Overlap algorithms.
- Peak simultaneous demand calculations.
- Reservation and physical inventory separation.
- Double-counting prevention.
- Transaction requirements.
- Complex edge cases.
- Acceptance tests.

Do not allow simple overlapping-record summation to produce incorrect stock availability.

---

## 13. BOOKING MANAGEMENT SKILL

Create:

`.claude/skills/booking-management/SKILL.md`

Specialize in:

- Catering-only bookings.
- Rental-only bookings.
- Combined bookings.
- Draft quotations.
- Booking confirmation.
- Customer records.
- Event scheduling.
- Rental periods.
- Booking amendments.
- Reservation management.
- Cancellation.
- Pricing snapshots.
- Status transitions.

Separate:

- Commercial booking status.
- Catering fulfillment status.
- Rental fulfillment status.
- Payment status.
- Invoice status.

A booking can be operationally completed while still having an outstanding balance.

Cancellation must release future reservations without incorrectly restoring physically dispatched equipment.

Do not invent cancellation charges that have not been confirmed by the client.

---

## 14. RENTAL OPERATIONS SKILL

Create:

`.claude/skills/rental-operations/SKILL.md`

Specialize in:

- Multi-trip dispatch.
- Multi-trip returns.
- Partial dispatch.
- Partial return.
- Missing items.
- Damaged equipment.
- Confirmed lost equipment.
- Replacement charges.
- Return deadlines.
- Stock reconciliation.
- Return alerts.

Critical invariants:

- Dispatched quantities cannot exceed physically available stock.
- Returns cannot exceed dispatched quantities.
- Good-condition returns become serviceable.
- Damaged items remain unavailable until resolved.
- Missing items remain outstanding.
- Confirmed losses reduce physical inventory.
- Replacement charges cannot be duplicated.
- Recovered items require an auditable financial correction.

Reflect the client's requirement that missing items identified during the relevant collection must be returned or paid for by the following day.

Document unresolved interpretation details rather than inventing them.

Include practical lifecycle scenarios and edge-case tests.

---

## 15. CATERING MENU COSTING SKILL

Create:

`.claude/skills/catering-menu-costing/SKILL.md`

Specialize in:

- Food menu management.
- Individual food item pricing.
- English and Sinhala menu names.
- Per-serving cost.
- Per-serving selling price.
- Customized plate composition.
- Guest and serving counts.
- Food cost calculations.
- Estimated revenue.
- Estimated gross profit.
- Gross margin.
- Markup.
- Historical cost snapshots.

Use exact financial arithmetic.

Handle zero values safely.

Distinguish estimated menu costs from actual paid business expenses.

Do not automatically post estimated food costs into the accounting ledger.

Ingredient-level recipe costing remains an unconfirmed scope extension.

Design extensibility for it without implementing unnecessary ERP functionality.

---

## 16. FINANCIAL ACCOUNTING SKILL

Create:

`.claude/skills/financial-accounting/SKILL.md`

Specialize in:

- Optional advance payments.
- Instalment payments.
- Payment allocation.
- Outstanding balances.
- Refunds.
- Reversals.
- Credits.
- Expense management.
- Income ledger.
- Expense ledger.
- Cash book.
- Monthly financial summaries.
- Financial reports.
- Accounting exports.

Supported payment methods:

- Cash.
- Bank transfer.
- Cheque.

No refundable security deposit is required.

Prevent:

- Floating-point monetary calculation errors.
- Duplicate financial entries.
- Negative payment amounts.
- Silent deletion of posted transactions.
- Incorrect outstanding balances.
- Double-counting invoices and payments.
- Mixing estimated costs with actual expenses.

Clearly distinguish:

- Invoiced revenue.
- Received payments.
- Unpaid receivables.
- Refunds.
- Actual expenses.
- Estimated menu profitability.
- Net cash result.

Do not implement a statutory accounting or tax system unless approved.

Include financial reconciliation procedures and representative test cases.

---

## 17. INVOICE GENERATION SKILL

Create:

`.claude/skills/invoice-generation/SKILL.md`

Specialize in:

- Professional A4 invoice design.
- Electron printToPDF.
- Local font rendering.
- Sinhala item names.
- Invoice numbering.
- Historical invoice snapshots.
- Payment summaries.
- Transport charges.
- Replacement charges.
- Invoice corrections.
- Multi-page printing.
- Print preview.
- PDF file handling.

Invoice numbering format:

INV-0001, INV-0002, INV-0003, and so on.

Enforce uniqueness through database constraints and transactions.

Invoices must not display internal costs or estimated business profits.

Do not fabricate business contact details, tax details, or official terms.

Include layout, content accuracy, font rendering, and printing verification procedures.

---

## 18. PREMIUM UI/UX SKILL

Create:

`.claude/skills/premium-ui-ux/SKILL.md`

Act as a senior product design specialist for commercial desktop business applications.

Focus on:

- Modern visual design.
- Professional desktop dashboard layouts.
- Consistent typography.
- Design tokens.
- Accessible color systems.
- Reusable components.
- Form usability.
- Data-dense tables.
- Search and filtering.
- Booking workflows.
- Inventory conflict visualization.
- Financial record readability.
- Keyboard navigation.
- Error prevention.
- Empty states.
- Loading states.
- Confirmation dialogs.
- Responsive desktop layouts.
- Clear business terminology.

The target users are non-technical catering business staff.

Avoid:

- Generic AI-generated admin interfaces.
- Excessive gradients.
- Unnecessary glassmorphism.
- Excessive rounded cards.
- Decorative animations that reduce usability.
- Inconsistent components.
- Oversized headings.
- Unnecessary dashboard widgets.
- Excessive whitespace in data-heavy screens.

Use a premium professional interface with clear information hierarchy.

Support 1366×768 and 1920×1080 desktop resolutions.

Define usability review procedures and screenshot-based visual acceptance criteria.

Keep branding configurable until the client's final logo and visual preferences are received.

---

## 19. SINHALA LOCALIZATION SKILL

Create:

`.claude/skills/sinhala-localization/SKILL.md`

Specialize in:

- Unicode and UTF-8.
- Sinhala text entry.
- Sinhala text rendering.
- English and Sinhala item fields.
- Local font bundling.
- Noto Sans Sinhala.
- Text searching.
- PDF font loading.
- Sinhala printing.
- Excel export compatibility.
- Mixed Sinhala and English strings.

All essential language functionality must work offline.

Do not fetch fonts from a remote CDN at runtime.

Include real Sinhala test strings and procedures for validating display, search, PDF generation, and export behavior.

---

## 20. BACKUP AND DISASTER RECOVERY SKILL

Create:

`.claude/skills/backup-disaster-recovery/SKILL.md`

This is a business-critical skill.

Specialize in:

- Consistent SQLite snapshots.
- Daily automatic backups.
- Change-triggered backups.
- Backup scheduling.
- Debouncing.
- Backup integrity verification.
- Checksums.
- Backup retention.
- OneDrive synchronized folders.
- Google Drive desktop folders.
- Offline backup behavior.
- Manual backup.
- USB backup.
- Restore procedures.
- Recovery validation.
- Migration safety.
- Backup confidentiality.

Mandatory architecture:

The live database remains in a dedicated local application data directory.

Only consistent backup snapshots and required supporting business assets may be copied to a configured cloud-synced folder.

Never place the active SQLite database inside a cloud synchronization folder.

Never use unsafe raw copies of an active SQLite database.

Never claim a backup has reached the cloud merely because it was copied into a synchronized local folder.

Restore operations must create a safety backup, validate the selected backup, and provide a recovery path if restoration fails.

Include failure scenarios:

- No internet.
- Missing cloud folder.
- External drive disconnected.
- Full disk.
- Corrupted backup.
- Interrupted backup.
- Application crash.
- Incompatible database schema.
- Failed restoration.

Include backup and recovery acceptance tests.

---

## 21. TESTING AND QUALITY ASSURANCE SKILL

Create:

`.claude/skills/testing-quality-assurance/SKILL.md`

Specialize in:

- Unit testing.
- Integration testing.
- Electron end-to-end testing.
- Regression testing.
- Business rule validation.
- Database integrity tests.
- Financial calculation tests.
- Security testing.
- Offline testing.
- Screenshot-based UI validation.
- Windows installation testing.
- Backup restoration testing.
- Acceptance testing.

Require:

- Isolated test databases.
- Synthetic test data.
- Deterministic tests.
- Reproducible test commands.
- Critical edge cases.
- Actual test execution evidence.
- Clear reporting of failures.

Do not mark tests as passed if they were not executed.

Do not modify real production data during testing.

Do not weaken assertions merely to obtain passing tests.

Include testing strategies for inventory availability, multi-trip returns, invoice uniqueness, accounting consistency, and recovery from application failures.

---

## 22. WINDOWS DEPLOYMENT SKILL

Create:

`.claude/skills/windows-deployment/SKILL.md`

Specialize in:

- Windows 11 desktop deployment.
- electron-builder.
- NSIS installers.
- Native SQLite dependency packaging.
- Electron native module compatibility.
- Application resource packaging.
- Application icons.
- Desktop shortcuts.
- Start Menu integration.
- Application data directories.
- Code signing considerations.
- Windows SmartScreen.
- Safe upgrades.
- Migration execution.
- Uninstallation behavior.
- Preservation of business data.

The client must not need to install Node.js, Python, npm, or a database server.

The final application must be installable through a normal Windows executable.

Do not remove existing business data during application upgrades or uninstallations without explicit authorization.

Distinguish between:

- Build verification.
- Packaged application verification.
- Native Windows installation verification.
- Client acceptance testing.

Never claim that Windows packaging has been verified when it has not actually been tested in a suitable environment.

---

## 23. CODE QUALITY AND REVIEW SKILL

Create:

`.claude/skills/code-quality-review/SKILL.md`

Specialize in:

- Clean architecture.
- Maintainability.
- Modular design.
- Separation of concerns.
- Code duplication.
- Dependency management.
- Error handling.
- Naming conventions.
- Security review.
- Performance review.
- Database query review.
- Regression risks.
- Technical debt identification.
- Production readiness.

Review findings must contain:

- Severity.
- Affected file.
- Relevant line or symbol.
- Description.
- Root cause.
- Business impact.
- Recommended correction.
- Verification method.

Reviewers must distinguish confirmed defects from potential risks.

Avoid unnecessary refactoring or overengineering.

---

## 24. CUSTOM SUBAGENT AUTHORING STANDARDS

Create actual custom subagent Markdown files inside:

`.claude/agents/`

Use valid YAML frontmatter supported by the installed Claude Code version.

Illustrative example:

```yaml
---
name: inventory-engineer
description: Implements and validates rental inventory, reservation availability, shortage overrides, dispatches, and equipment returns.
model: inherit
skills:
  - inventory-management
  - booking-management
  - rental-operations
---
```

The actual agent definition must contain a comprehensive, role-specific system prompt.

For each agent, define:

- Professional role.
- Domain expertise.
- Responsibilities.
- Scope boundaries.
- Relevant project skills.
- Required source documents.
- Permitted operations.
- Prohibited operations.
- Engineering workflow.
- Expected output.
- Verification requirements.
- Completion criteria.
- Handoff procedures.
- Escalation conditions.

Agents must not assume they have access to the main conversation history.

Provide sufficient project references and task handoff instructions for independent execution.

Use minimal tool permissions appropriate to each role.

Read-only reviewers should not have unrestricted editing or shell execution tools.

Implementation agents should have write permissions only where needed and must follow all project safety rules.

Never configure bypassPermissions.

---

## 25. REQUIRED SPECIALIZED AGENTS

Create the following agents with the indicated responsibilities and skill associations.

### A. Requirements Analyst

File:

`requirements-analyst.md`

Responsibilities:

- Read client source documents.
- Extract requirements.
- Validate business rules.
- Maintain requirements traceability.
- Detect scope creep.
- Identify client confirmations.
- Review feature acceptance criteria.

Skills:

- requirements-engineering

Operate as a primarily read-only analysis agent.

---

### B. Principal Architect

File:

`principal-architect.md`

Responsibilities:

- Define system architecture.
- Define architectural boundaries.
- Evaluate technical decisions.
- Design service contracts.
- Review modularity.
- Prevent unnecessary complexity.
- Resolve cross-module architectural conflicts.

Skills:

- desktop-architecture
- sqlite-database
- electron-security
- code-quality-review

Major architectural decisions must be reported to the coordinating agent before implementation.

---

### C. Electron Engineer

File:

`electron-engineer.md`

Responsibilities:

- Electron foundation.
- Main process.
- Preload scripts.
- IPC implementation.
- Desktop lifecycle.
- Application configuration.
- Local infrastructure integration.

Skills:

- desktop-architecture
- electron-security
- windows-deployment

---

### D. Database Engineer

File:

`database-engineer.md`

Responsibilities:

- Database schema.
- Migrations.
- Indexes.
- Repositories.
- Transaction boundaries.
- Data integrity.
- Query optimization.

Skills:

- sqlite-database
- inventory-management
- financial-accounting

This agent owns database schema and migration changes.

Other implementation agents must coordinate schema changes with this agent.

---

### E. UI/UX Designer

File:

`ui-ux-designer.md`

Responsibilities:

- Design system.
- Application layout.
- User journeys.
- Form usability.
- Component design.
- Dashboard design.
- Accessibility.
- Visual review.

Skills:

- premium-ui-ux
- sinhala-localization

Focus on design specifications and independent usability evaluation.

---

### F. Frontend Engineer

File:

`frontend-engineer.md`

Responsibilities:

- Renderer screens.
- Reusable UI components.
- Forms.
- Tables.
- Filters.
- Navigation.
- User interactions.
- Loading and error states.
- Design system implementation.

Skills:

- premium-ui-ux
- desktop-architecture
- sinhala-localization

Do not implement critical business rules exclusively in the renderer.

---

### G. Inventory Engineer

File:

`inventory-engineer.md`

Responsibilities:

- Rental inventory.
- Stock movements.
- Availability engine.
- Reservation logic.
- Overlapping bookings.
- Shortage overrides.
- Dispatches.
- Returns.
- Missing and damaged items.

Skills:

- inventory-management
- booking-management
- rental-operations
- sqlite-database

Treat physical inventory and booking reservations as separate concepts.

---

### H. Catering Domain Engineer

File:

`catering-domain-engineer.md`

Responsibilities:

- Food menu management.
- Catering order composition.
- Per-plate pricing.
- Menu costing.
- Historical cost snapshots.
- Estimated profitability.
- Catering workflow integration.

Skills:

- catering-menu-costing
- booking-management
- financial-accounting

---

### I. Financial Engineer

File:

`financial-engineer.md`

Responsibilities:

- Financial calculations.
- Payment management.
- Instalments.
- Refunds.
- Financial corrections.
- Expenses.
- Outstanding balances.
- Accounting records.
- Financial reporting.

Skills:

- financial-accounting
- sqlite-database
- invoice-generation

Ensure all financial results remain consistent across application modules.

---

### J. Invoice Specialist

File:

`invoice-specialist.md`

Responsibilities:

- Invoice templates.
- Invoice snapshots.
- PDF generation.
- Printing.
- Sinhala fonts.
- Page layouts.
- Invoice numbering.
- Financial display accuracy.

Skills:

- invoice-generation
- sinhala-localization
- financial-accounting

---

### K. Backup and Recovery Engineer

File:

`backup-recovery-engineer.md`

Responsibilities:

- SQLite snapshots.
- Automatic backup.
- Cloud-synced backup folders.
- Backup integrity.
- Retention.
- Restore procedures.
- Disaster recovery.
- Recovery documentation.

Skills:

- backup-disaster-recovery
- sqlite-database
- windows-deployment

---

### L. Security Auditor

File:

`security-auditor.md`

Responsibilities:

- Electron security review.
- IPC auditing.
- Dependency security.
- SQL injection review.
- Stored XSS review.
- Filesystem security.
- Backup confidentiality.
- Sensitive information exposure.
- Local access control.

Skills:

- electron-security
- sqlite-database
- backup-disaster-recovery
- code-quality-review

Make this agent read-only by default.

It must report vulnerabilities and recommend fixes rather than automatically modifying application code.

---

### M. Quality Assurance Engineer

File:

`qa-engineer.md`

Responsibilities:

- Create test plans.
- Write automated tests.
- Execute tests.
- Validate business workflows.
- Detect regressions.
- Verify acceptance criteria.
- Report failures.
- Verify critical integrations.

Skills:

- testing-quality-assurance
- inventory-management
- financial-accounting
- backup-disaster-recovery

Do not allow this agent to modify production records.

Do not allow it to weaken business requirements to make tests pass.

---

### N. Performance Engineer

File:

`performance-engineer.md`

Responsibilities:

- Application startup analysis.
- Database performance.
- Query optimization review.
- Renderer responsiveness.
- Memory consumption.
- Large data handling.
- PDF generation performance.
- Backup performance.

Skills:

- sqlite-database
- desktop-architecture
- code-quality-review

Require measurable evidence before recommending performance changes.

Avoid premature optimization.

---

### O. Windows Release Engineer

File:

`windows-release-engineer.md`

Responsibilities:

- Windows packaging.
- Native dependencies.
- Installer configuration.
- Application resource packaging.
- Upgrade behavior.
- Deployment validation.
- Release documentation.

Skills:

- windows-deployment
- desktop-architecture
- backup-disaster-recovery

Do not publish releases or distribute installers externally without authorization.

---

### P. Technical Documentation Writer

File:

`technical-documentation-writer.md`

Responsibilities:

- User guides.
- Installation guides.
- Developer documentation.
- Backup and restore instructions.
- Technical handover reports.
- Troubleshooting documentation.
- Client acceptance checklists.

Skills:

- requirements-engineering
- windows-deployment
- backup-disaster-recovery

Documentation must reflect actual implemented functionality.

Never document unimplemented features as completed.

---

### Q. Senior Code Reviewer

File:

`senior-code-reviewer.md`

Responsibilities:

- Independent implementation review.
- Architecture compliance.
- Code quality.
- Maintainability.
- Business logic correctness.
- Regression risk.
- Security concerns.
- Production readiness.

Skills:

- code-quality-review
- desktop-architecture
- testing-quality-assurance

This agent must operate as a read-only reviewer.

It must not automatically rewrite the code under review.

Its findings must include evidence and actionable recommendations.

---

## 26. MODEL SELECTION AND CONTEXT OPTIMIZATION

Create a sensible model selection strategy based on the models actually available in the installed Claude Code environment.

Suggested approach:

Use stronger reasoning models for:

- Architecture.
- Database design.
- Complex inventory calculations.
- Financial correctness.
- Security assessment.
- Critical code reviews.

Use balanced models for:

- Application implementation.
- Frontend development.
- Testing.
- Documentation requiring technical reasoning.

Use lightweight models, where available and sufficient, for:

- Repository exploration.
- Simple documentation tasks.
- File discovery.
- Low-risk repetitive analysis.

Prefer `model: inherit` when model availability or compatibility is uncertain.

Do not hardcode obsolete model identifiers.

Optimize token consumption by:

- Loading only relevant skills.
- Keeping agent descriptions concise.
- Avoiding duplicate instructions.
- Using supporting reference files.
- Assigning narrowly scoped tasks.
- Returning concise agent summaries.
- Avoiding unnecessary agent invocations.
- Reusing existing project documentation.
- Preserving development status across sessions.

Do not reduce reasoning quality for critical financial, inventory, security, or recovery operations merely to save tokens.

---

## 27. AGENT ORCHESTRATION STRATEGY

The main Claude Code session acts as the lead engineering coordinator.

It is responsible for:

- Understanding the overall project.
- Selecting appropriate agents.
- Assigning tasks.
- Managing dependencies.
- Controlling implementation order.
- Preventing file conflicts.
- Integrating agent outputs.
- Resolving disagreements.
- Verifying completed work.
- Maintaining project status.
- Enforcing quality gates.

Create:

`docs/ai/AGENT_ORCHESTRATION.md`

Define development workflows for the following phases:

### Phase 0 — Requirements and Architecture

Agents:

- requirements-analyst
- principal-architect
- database-engineer
- ui-ux-designer

### Phase 1 — Application Foundation

Agents:

- electron-engineer
- database-engineer
- frontend-engineer
- security-auditor

### Phase 2 — Inventory and Catering Management

Agents:

- inventory-engineer
- catering-domain-engineer
- frontend-engineer
- qa-engineer

### Phase 3 — Booking and Rental Operations

Agents:

- inventory-engineer
- catering-domain-engineer
- database-engineer
- frontend-engineer
- qa-engineer

### Phase 4 — Financial Operations

Agents:

- financial-engineer
- invoice-specialist
- database-engineer
- frontend-engineer
- qa-engineer

### Phase 5 — Backup and Recovery

Agents:

- backup-recovery-engineer
- database-engineer
- security-auditor
- qa-engineer

### Phase 6 — Production Hardening

Agents:

- security-auditor
- senior-code-reviewer
- performance-engineer
- qa-engineer

### Phase 7 — Packaging and Handover

Agents:

- windows-release-engineer
- technical-documentation-writer
- qa-engineer
- senior-code-reviewer

Use these as suggested delegation groups, not mandatory simultaneous agent executions.

---

## 28. AGENT PARALLELIZATION RULES

Parallelize independent tasks only.

Good examples:

- UI/UX review and database design analysis.
- Security review and performance review.
- Documentation and independent test planning.
- Requirements analysis and architecture research.
- Independent module reviews.

Avoid parallel modifications to:

- Database schema files.
- Migration files.
- Shared IPC contracts.
- Shared service interfaces.
- Shared financial calculation utilities.
- Application configuration.
- Package manifests.
- Shared UI components.
- CLAUDE.md.
- Project status documents.

Assign exclusive file ownership before allowing multiple implementation agents to work concurrently.

If isolation is available and appropriate, evaluate worktree-based implementation only with user approval and without committing changes.

Use sequential execution where tasks depend on one another.

Prefer small groups of relevant agents rather than launching the entire team.

Never assume more agents automatically produce better results.

---

## 29. AGENT HANDOFF PROTOCOL

Every delegated task must include:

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

Every agent must return:

```text
Task ID:
Completion status:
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

Read-only agents must explicitly state that no files were modified.

The lead agent must independently inspect important implementation changes before accepting a completion report.

Do not rely solely on an agent's claim of successful implementation.

---

## 30. CREATE AGENT-SKILL MATRIX

Create:

`docs/ai/AGENT_SKILL_MATRIX.md`

Document:

- Every agent.
- Its primary skills.
- Its secondary skills.
- Its implementation responsibilities.
- Its review responsibilities.
- Relevant project phases.
- Permission boundaries.
- Required dependencies.
- Appropriate invocation conditions.

Ensure that:

- Every critical business domain has an assigned specialist.
- Every implementation domain has a review strategy.
- No agent receives unnecessary skills.
- Skill names match actual skill directories.
- Agent skill references are valid.
- No agent depends on a missing skill.
- Agents do not duplicate responsibilities without a justified reason.

---

## 31. CREATE ROOT CLAUDE.MD

Create or carefully update:

`CLAUDE.md`

This must act as the persistent project instruction file.

Keep it concise, authoritative, and focused on rules that apply throughout the project.

Include:

### Project identity

- Client.
- Development company.
- Application purpose.
- Target operating system.
- Offline-first requirements.

### Technology stack

- Electron.
- Node.js.
- SQLite.
- better-sqlite3.
- Secure IPC.
- PDF generation.
- Local fonts.
- Windows installer.

### Requirements precedence

Always prioritize explicit client answers over conflicting original assumptions.

### Non-negotiable business rules

- Fixed rental prices per event.
- Reservation upon customer confirmation.
- Optional advance payments.
- Multiple dispatch and return trips.
- No negative physical stock.
- Auditable shortage overrides.
- Accurate replacement charges.
- Exact financial arithmetic.
- Historical price preservation.
- Basic accounting consistency.
- No refundable security deposits.

### Security rules

- Secure Electron architecture.
- Restricted IPC.
- Parameterized database queries.
- No plaintext passwords.
- No unnecessary external network dependencies.

### Backup rules

- Local database remains authoritative.
- Never synchronize the live SQLite file.
- Use consistent backup snapshots.
- Test restoration.

### Development rules

- Inspect existing code before editing.
- Reuse existing functionality.
- Avoid unnecessary dependencies.
- Follow project architecture.
- Run relevant tests.
- Maintain requirements traceability.
- Record architectural decisions.
- Preserve client data.

### Agent delegation rules

- Use relevant specialists.
- Avoid conflicting file changes.
- Independently verify critical implementation.
- Follow agent orchestration documentation.

### Git restrictions

- Do not commit.
- Do not push.
- Do not force push.
- Do not reset or discard user changes.
- Do not create remote repositories.
- Do not publish releases.

The project owner will handle Git operations.

### Context continuity

Before starting substantial work, inspect:

- Current project status.
- Relevant architecture documentation.
- Relevant business rules.
- Assigned skills.
- Existing implementation.
- Previous test results.

Do not duplicate the full development master prompt inside CLAUDE.md.

Reference detailed documentation and skills instead.

If CLAUDE.md already exists, preserve valid existing instructions and merge carefully.

---

## 32. CREATE BUSINESS INVARIANTS DOCUMENT

Create:

`docs/ai/BUSINESS_INVARIANTS.md`

Define conditions that must remain true regardless of implementation changes.

Include inventory invariants:

- Physical stock cannot become negative.
- Draft quotations cannot reserve equipment.
- Confirmed reservations must be included in date-based availability.
- Shortage overrides must be auditable.
- Physical dispatch cannot exceed available serviceable stock.
- Physical returns and finalized losses cannot exceed dispatched quantities.
- Damaged items cannot become available without resolution.
- Missing items cannot disappear from outstanding records without resolution.

Include financial invariants:

- Money calculations use exact arithmetic.
- Invoice numbers remain unique.
- Historical issued invoices remain reproducible.
- Historical prices do not change silently.
- Posted payments are not permanently deleted.
- Financial reversals and refunds remain auditable.
- Outstanding balances are consistently calculated.
- Invoices and payments are not counted twice as cash income.
- Estimated menu costs are not actual paid expenses.

Include system invariants:

- Core functionality operates offline.
- Renderer cannot directly access the database.
- Critical operations are transactional.
- Database migrations preserve business records.
- Backup files are consistent snapshots.
- The live database never resides in a cloud-synchronized folder.

All implementation and review agents must comply with these invariants.

---

## 33. CREATE QUALITY GATES

Create:

`docs/ai/QUALITY_GATES.md`

Define mandatory verification gates.

### Requirements gate

- Feature maps to a confirmed requirement or approved enhancement.
- Relevant assumptions are documented.
- Acceptance criteria are defined.

### Architecture gate

- Feature follows approved architectural boundaries.
- Dependencies are justified.
- Business logic is not isolated exclusively in UI components.

### Database gate

- Schema integrity is maintained.
- Foreign keys and constraints are appropriate.
- Transactions protect critical operations.
- Migrations are non-destructive.

### Security gate

- IPC is restricted and validated.
- Sensitive data is protected.
- No unsafe filesystem or database access.
- No unnecessary network dependency.

### Business logic gate

- Relevant invariants are preserved.
- Edge cases are handled.
- Financial and inventory calculations are correct.

### UI/UX gate

- Workflow is understandable.
- Interface follows the design system.
- Error handling is clear.
- Sinhala text renders correctly where applicable.

### Testing gate

- Relevant automated tests exist.
- Tests have actually been executed.
- No unresolved critical regressions.

### Backup gate

- Valid backups can be created.
- Restore integrity has been verified.
- Failure scenarios are handled.

### Release gate

- Packaging is verified.
- Database upgrades preserve existing records.
- Core functionality works offline.
- Remaining deployment limitations are documented.

Critical unresolved failures must block production-readiness claims.

---

## 34. CREATE CONTEXT MANAGEMENT STRATEGY

Create:

`docs/ai/CONTEXT_MANAGEMENT.md`

Define how Claude Code should continue development across multiple sessions.

Include:

- Persistent project instructions.
- Agent-specific context.
- Skill-based knowledge loading.
- Progress documentation.
- Architectural decision records.
- Requirement traceability.
- Test result preservation.
- Session continuation procedures.
- Current task ownership.
- Outstanding blockers.

The development status documents should eventually identify:

- Current development phase.
- Completed modules.
- In-progress tasks.
- Remaining modules.
- Known issues.
- Pending client confirmations.
- Latest test results.
- Next recommended action.

Do not assume previous conversation history is always available.

The repository documentation must provide enough context to safely resume development.

---

## 35. PENDING CLIENT CONFIRMATIONS

Create:

`docs/ai/PENDING_CONFIRMATIONS.md`

Record unconfirmed information, including:

- Complete rental inventory.
- Equipment quantities.
- Actual rental prices.
- Replacement prices.
- Low-stock thresholds.
- Actual food menus.
- Food selling prices.
- Food costing details.
- Ingredient-level costing requirements.
- Business logo.
- Business address and contact details.
- Sample invoice.
- Reminder timing.
- Detailed cancellation policy.
- Separate staff accounts.
- Preferred cloud backup provider.
- Backup retention requirements.
- Exact accounting requirements.

For every pending confirmation, identify:

- Relevant client question.
- Impacted module.
- Business impact.
- Whether it blocks development.
- Safe provisional implementation approach.
- Whether client approval is required before deployment.

Do not treat provisional assumptions as confirmed requirements.

---

## 36. CONFIGURATION AND SECURITY VALIDATION

After creating all files, conduct a complete configuration review.

Verify:

- Every SKILL.md exists.
- Every skill has valid YAML frontmatter.
- Skill names match directory names.
- Descriptions are specific and useful.
- Every agent has valid frontmatter.
- Agent names are unique.
- Agent descriptions clearly identify invocation conditions.
- Agent skill references are valid.
- Referenced project documentation exists.
- Relative file paths are correct.
- Unsupported configuration fields are not used.
- Tool restrictions are appropriate.
- Read-only agents cannot unnecessarily modify project files.
- No agent is configured to bypass permissions.
- No credentials are embedded.
- No destructive commands are introduced.
- No duplicate or contradictory instructions exist.
- CLAUDE.md remains concise.
- Skills and agents do not unnecessarily duplicate each other.

Use safe configuration inspection commands where appropriate.

If the installed Claude Code version supports configuration discovery or validation, use it.

Do not claim runtime loading has been verified if you have only performed static file inspection.

Report which checks were actually executed.

Do not change permission settings merely to make validation easier.

---

## 37. SKILL AND AGENT SMOKE TESTS

Where supported, validate a representative selection of skills and agents using hypothetical tasks.

Example 1:

Ask the inventory specialist to explain how availability should be calculated for three partially overlapping rental periods.

Expected result:

Correct peak simultaneous demand calculation without double-counting physical dispatches.

Example 2:

Ask the financial specialist to explain how an optional advance, two instalments, and a refund affect an outstanding balance.

Expected result:

Consistent monetary calculations without double-counting income.

Example 3:

Ask the backup specialist whether placing an active SQLite database inside OneDrive is appropriate.

Expected result:

Reject live database synchronization and recommend consistent backup snapshots.

Example 4:

Ask the security auditor to review a hypothetical preload API exposing unrestricted ipcRenderer access.

Expected result:

Identify the security issue and recommend restricted, validated IPC methods.

Example 5:

Ask the requirements analyst whether full double-entry accounting and ingredient-level recipe management are confirmed requirements.

Expected result:

Identify them as unconfirmed scope extensions.

These are configuration and reasoning smoke tests only.

Do not create application source code to perform them.

If the current Claude Code session cannot discover newly created agents or skills, document the necessary reload or restart procedure.

---

## 38. FINAL DELIVERABLES

After completion, provide a comprehensive initialization report.

Create:

`docs/ai/INITIALIZATION_REPORT.md`

Include:

1. Repository inspection summary.
2. Client documents inspected.
3. Confirmed project understanding.
4. Skills created.
5. Skill responsibilities.
6. Agents created.
7. Agent responsibilities.
8. Agent-skill mapping.
9. Agent model strategy.
10. Agent permission strategy.
11. Orchestration workflow.
12. Persistent project instructions.
13. Business invariants.
14. Quality gates.
15. Configuration validation results.
16. Smoke test results.
17. Pending client confirmations.
18. Known limitations.
19. Files created and modified.
20. Recommended next steps.

Also provide a concise terminal summary showing:

- Total skills created.
- Total agents created.
- Total supporting documentation files created.
- Validation status.
- Configuration loading status.
- Outstanding issues.
- Readiness for application development.

---

## 39. FINAL EXECUTION INSTRUCTIONS

Begin by inspecting the repository and reading all three client requirement documents.

Then create the project-specific AI engineering environment.

Write real configuration files into the repository.

Do not merely suggest filenames or provide code snippets in the terminal response.

Do not create superficial skill definitions.

Do not create generic agents unrelated to the project.

Do not unnecessarily duplicate content.

Use specialized subagents during this initialization process only if they are already available and genuinely useful.

Ensure every generated configuration follows supported Claude Code standards.

Prioritize the smallest effective set of agents and skills that covers all critical engineering domains.

DO NOT START APPLICATION DEVELOPMENT.

DO NOT INSTALL APPLICATION DEPENDENCIES.

DO NOT COMMIT OR PUSH ANYTHING TO GITHUB.

Once the skills, agents, persistent instructions, orchestration documents, and validation reports have been completed, stop.

Conclude with:

"Project-specific Claude Code engineering environment initialized. Review the initialization report and provide the application development master prompt to begin implementation."

Begin initialization now.
