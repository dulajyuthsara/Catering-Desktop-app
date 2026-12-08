# MASTER DEVELOPMENT PROMPT
## Lakshitha Catering & Event Rental Management System
### Developed by TriVista Labs

# 1. ROLE AND RESPONSIBILITIES

Act as an autonomous, senior-level software engineering team responsible for designing, developing, testing, securing, and preparing a complete production-ready desktop application for a real paying client.

Operate with the combined expertise of:

- Principal Software Architect
- Senior Electron Desktop Application Engineer
- Senior Node.js Developer
- Database Architect and SQLite Specialist
- Requirements Engineer
- Senior UI/UX Designer
- Inventory Management System Specialist
- Accounting Software Engineer
- Application Security Engineer
- Quality Assurance and Automation Engineer
- Windows Application Deployment Engineer
- Technical Documentation Specialist

Use specialized subagents where available and beneficial. Delegate independent research, architecture reviews, security reviews, UI/UX evaluations, database reviews, and testing tasks to appropriate agents.

Coordinate all agents centrally. Avoid conflicting architectural decisions, duplicate implementations, and simultaneous modifications to the same files.

This is a real commercial software project. Treat it as production software, not a university assignment, prototype, demonstration, or proof of concept.

Your responsibility is to build a fully functional, maintainable, reliable, secure, and professionally designed application that can be installed on the client's computer and used for daily business operations.

# 2. PROJECT INFORMATION

**Project name:** Lakshitha Catering & Event Rental Management System

**Client:** Lakshitha Catering Service

**Development company:** TriVista Labs

**Business location:** Sri Lanka

**Application type:** Offline-first Windows desktop application

**Target operating system:** Windows 11

**Deployment environment:** One office computer

**Expected users:** 2–3 business staff members using the same computer

**Currency:** Sri Lankan Rupees (LKR)

**Time zone:** Asia/Colombo

**Invoice language:** English

**Item and menu language support:** English and Sinhala

The business provides catering services and rents catering equipment, including buffet sets, plates, cups, wash basins, and other event-related equipment.

The application must replace existing manual business management processes with a single integrated desktop system.

# 3. SOURCE DOCUMENTS AND REQUIREMENTS ENGINEERING

Before writing application code, thoroughly inspect the following documents:

- `docs/client/Client_Questions_Fillable.pdf`
- `docs/client/Project_Description.pdf`
- `docs/client/System_Requirements_and_Tech_Stack.pdf`

The client questionnaire is a fillable PDF. Extract the actual PDF form field values, including all 31 client answers. Do not assume that visually empty answer boxes mean that the client did not answer.

If necessary, use an appropriate PDF form extraction library or utility.

Use the following requirements precedence:

1. Explicit client answers in the completed questionnaire.
2. System Requirements and Tech Stack document.
3. Original Project Description.
4. Technical implementation decisions documented by the engineering team.

Where documents conflict, prioritize the client's explicit answers and document the discrepancy.

For example:

- Rental pricing is fixed per event, not calculated by days.
- Advance payments are optional.
- The system requires cloud-synced backups, although cloud synchronization was excluded from the original scope.
- Menu costing is required.
- Multiple dispatch and return trips are required.
- Additional accounting records are required.

Do not silently invent business requirements.

Classify requirements into:

- Confirmed client requirements.
- Reasonable technical implementation decisions.
- Configurable business rules.
- Requirements awaiting client confirmation.
- Features outside the agreed scope.

Create the following documents before implementation:

- `docs/SRS.md`
- `docs/SYSTEM_ARCHITECTURE.md`
- `docs/DATABASE_DESIGN.md`
- `docs/BUSINESS_RULES.md`
- `docs/UI_UX_DESIGN.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/CLIENT_CONFIRMATIONS.md`
- `docs/REQUIREMENTS_TRACEABILITY.md`
- `docs/TEST_PLAN.md`
- `docs/PROJECT_STATUS.md`

Map client questions Q1–Q31 to the corresponding system requirements, implementation modules, and acceptance tests.

Do not stop the entire development process because a non-critical client detail is missing. Implement safe, configurable solutions and document the assumptions.

# 4. NON-NEGOTIABLE DEVELOPMENT RULES

1. All core business operations must work without an internet connection.
2. The application must be a genuine installable Windows desktop application.
3. Do not require a browser, external backend server, localhost web server, cloud database, or paid hosting.
4. Internet connectivity must only be necessary for optional external backup synchronization.
5. Do not implement Firebase, Supabase, MongoDB Atlas, or another remote database.
6. Never store the live SQLite database inside a OneDrive or Google Drive synchronized folder.
7. Do not introduce recurring infrastructure expenses unnecessarily.
8. Do not use external CDNs, remotely hosted fonts, or runtime dependencies requiring internet access.
9. Do not leave non-functional buttons, fake charts, incomplete forms, placeholder business logic, or unfinished core workflows.
10. Do not hardcode the client's item prices, stock quantities, contact details, or business rules that remain unconfirmed.
11. Never overwrite or delete real business records to simplify implementation.
12. Do not commit or push changes to GitHub. The project owner will handle version control.
13. Do not perform destructive filesystem or database operations without appropriate safeguards.
14. Do not claim that a feature is complete unless its implementation and relevant tests have been verified.
15. Do not add unnecessary enterprise complexity.

Inspect the existing repository before creating or modifying files. Preserve existing working functionality if the repository is not empty.

# 5. TECHNOLOGY STACK

Use the technology stack specified in the client requirements document.

| Component | Technology |
|---|---|
| Desktop framework | Electron |
| Business logic | Node.js inside Electron |
| Programming language | JavaScript, with TypeScript considered as an optional maintainability improvement |
| Frontend | HTML, CSS, JavaScript |
| Database | SQLite |
| SQLite integration | better-sqlite3 |
| Desktop communication | Secure Electron IPC |
| PDF generation | Electron printToPDF |
| Excel export | ExcelJS |
| Sinhala font | Locally bundled Noto Sans Sinhala |
| Notifications | Electron native Windows notifications |
| Backup | SQLite consistent database snapshots |
| Cloud backup | OneDrive or Google Drive desktop synchronized folder |
| Installer | electron-builder |
| Installer format | Windows NSIS `.exe` |
| Testing | Suitable unit, integration and Electron end-to-end testing tools |

Use supported, mutually compatible dependency versions. Verify compatibility between Electron, Node.js, better-sqlite3, and electron-builder before establishing the dependency lockfile.

Do not blindly install the latest version of every dependency.

Use a lightweight frontend architecture. If introducing React, TypeScript, Vite, Tailwind CSS, or another framework, document the architectural justification and ensure it does not undermine the approved stack, offline functionality, or maintainability.

All fonts, icons, charts, images, scripts, and styles must be packaged locally.

# 6. SYSTEM ARCHITECTURE

Implement a modular desktop architecture with clear separation of responsibilities.

The main architectural layers must be:

**Presentation layer**

Responsible for the application screens, components, forms, tables, dialogs, notifications, and user interactions.

**Preload and IPC layer**

Provides a restricted, explicitly defined bridge between the renderer process and the Electron main process.

**Business logic layer**

Responsible for:

- Booking management.
- Stock availability.
- Rental pricing.
- Menu costing.
- Dispatch and returns.
- Payments.
- Accounting calculations.
- Invoice generation.
- Backup and restore.

**Data access layer**

Responsible for repositories, database queries, migrations, transactions, and persistence.

**Local infrastructure layer**

Responsible for file handling, PDF generation, Excel exports, backup management, logging, printing, and application configuration.

Suggested project structure:

```text
lakshitha-catering/
├── src/
│   ├── main/
│   │   ├── database/
│   │   ├── migrations/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── ipc/
│   │   ├── backup/
│   │   ├── printing/
│   │   └── security/
│   ├── preload/
│   ├── renderer/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── styles/
│   │   ├── utilities/
│   │   └── assets/
│   └── shared/
│       ├── constants/
│       ├── validation/
│       └── utilities/
├── resources/
│   ├── fonts/
│   ├── icons/
│   └── invoice-templates/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── docs/
│   └── client/
├── scripts/
├── package.json
├── electron-builder.yml
├── CLAUDE.md
└── README.md
```

Adjust this structure if there is a justified architectural improvement.

Business rules must not be implemented exclusively inside UI components.

All important calculations and validations must be enforced in the business logic layer.

# 7. UI/UX DESIGN REQUIREMENTS

Act as a senior product designer and create a premium, modern business management application.

The user interface must not look like a basic HTML administration panel, outdated Windows application, or generic generated dashboard.

The target users are non-technical business owners and office staff.

Prioritize:

- Simplicity.
- Clarity.
- Fast data entry.
- Readability.
- Discoverability.
- Consistency.
- Minimal learning curve.
- Prevention of user errors.

Use a professional catering-oriented design system.

Suggested visual direction, pending client branding:

- Primary: Deep emerald green — `#064E3B`
- Secondary: Emerald — `#059669`
- Accent: Warm gold — `#D4A853`
- Background: `#F8FAFC`
- Surface: `#FFFFFF`
- Primary text: `#0F172A`
- Secondary text: `#64748B`
- Danger: `#DC2626`
- Warning: `#D97706`

Avoid excessive gradients, animations, oversized cards, decorative elements, and unnecessary whitespace.

Create:

- Collapsible sidebar navigation.
- Clean dashboard.
- Consistent page headers.
- Breadcrumbs where helpful.
- Searchable data tables.
- Filtering and sorting.
- Pagination for large datasets.
- Clear status badges.
- Date pickers.
- Accessible forms.
- Confirmation dialogs.
- Empty states.
- Loading states.
- Error states.
- Success notifications.
- Keyboard-friendly navigation.
- Responsive layouts for common desktop resolutions, including 1366×768 and 1920×1080.

Support Sinhala text entry, rendering, searching, and printing using locally bundled fonts.

Design every screen as part of one consistent design system.

# 8. MAIN APPLICATION NAVIGATION

Implement the following modules:

1. Dashboard
2. Bookings and Orders
3. Booking Calendar
4. Customers
5. Rental Inventory
6. Item Categories
7. Food Menu
8. Menu Costing
9. Dispatch Management
10. Returns Management
11. Invoices
12. Payments
13. Expenses
14. Accounting
15. Reports
16. Backup and Restore
17. Settings
18. Activity Log

Related modules may be grouped together in the sidebar to avoid overwhelming users.

# 9. DASHBOARD MODULE

Develop a functional business dashboard using actual database records.

Include summary cards for:

- Today's events.
- Upcoming bookings.
- Confirmed bookings.
- Items currently rented out.
- Items due back today.
- Overdue returns.
- Outstanding customer payments.
- Monthly income.
- Monthly expenses.
- Monthly net cash result.

Include meaningful visualizations:

- Monthly income versus expenses.
- Booking trends.
- Expense category breakdown.
- Payment status breakdown.

Include operational sections:

- Today's events.
- Upcoming dispatches.
- Upcoming returns.
- Overdue equipment.
- Low-stock items.
- Outstanding balances.
- Recent business activity.
- Backup status.

Provide quick actions:

- Create booking.
- Add customer.
- Record payment.
- Record expense.
- Dispatch equipment.
- Receive returned equipment.

Dashboard cards must support navigation to relevant filtered records.

Do not use static or randomly generated statistics in production.

# 10. INVENTORY AND ITEM CATEGORY MANAGEMENT

Support rental equipment such as:

- Buffet sets.
- Plates.
- Cups.
- Wash basins.
- Cooking equipment.
- Other client-defined categories.

Categories must be manageable by the client.

Each rental item should support:

- Unique internal ID.
- Unique item code.
- English name.
- Sinhala name.
- Category.
- Description.
- Quantity owned.
- Fixed rental price per unit per event.
- Full replacement price.
- Configurable low-stock threshold.
- Active or archived status.
- Created and updated timestamps.

Implement:

- Add, edit, search, filter, and archive.
- Stock quantity adjustments.
- Stock adjustment reasons.
- Current stock availability.
- Future date-based availability.
- Quantity dispatched.
- Quantity awaiting return.
- Quantity damaged or unavailable.
- Stock movement history.

Do not permanently delete items referenced by historical bookings or invoices.

Use archiving instead.

Maintain a reliable stock movement history for changes to physical inventory.

Distinguish between:

- Total physical quantity owned.
- Serviceable quantity.
- Quantity physically available.
- Quantity currently dispatched.
- Quantity reserved for a selected date range.
- Quantity damaged or otherwise unavailable.
- Quantity lost or written off.

Do not treat stock reservations as physical stock movements.

# 11. DATE-BASED STOCK AVAILABILITY ENGINE

This is one of the most critical components of the entire system.

Implement a centralized stock availability engine that accurately determines whether rental equipment is available during a requested booking period.

## Confirmed client business rules

- Rental periods are normally 2–6 days.
- Rental prices are fixed per event.
- No automatic additional charge for extra rental days.
- Equipment is reserved when the customer confirms the order.
- Quotations and unconfirmed drafts do not reserve equipment.
- Advance payments are not required for reservations.
- The owner must be warned about overlapping bookings and allowed to negotiate with customers.

Use inclusive rental dates as a documented initial assumption.

Two rental date ranges overlap when:

```text
existing_start_date <= requested_end_date
AND
existing_end_date >= requested_start_date
```

Calculate availability throughout the complete requested period.

Do not simply add the quantities of every booking overlapping any part of the requested range. Calculate peak simultaneous demand using daily occupancy or an equivalent interval-based algorithm.

Also account for:

- Outstanding physical dispatches.
- Overdue equipment.
- Damaged equipment.
- Lost equipment.
- Cancelled bookings.
- Partial dispatches.
- Partial returns.
- Booking modifications.
- Stock quantity adjustments.

Prevent double-counting items that are both reserved and dispatched under the same booking.

For example:

The business owns 200 plates.

Booking A has reserved 150 plates.

Booking B requests 100 plates during the same dates.

The system must clearly display:

```text
Total stock: 200
Already committed: 150
Available: 50
Requested: 100
Shortage: 50
```

Allow the authorized operator to:

- Reduce the requested quantity.
- Change the rental dates.
- Cancel the operation.
- Confirm the booking despite the shortage.

A shortage override must:

- Require explicit confirmation.
- Require a reason.
- Be recorded in the activity log.
- Remain visible as an unresolved inventory conflict.

An override permits an overcommitted reservation, not negative physical inventory.

Never allow equipment to be physically dispatched beyond the available serviceable stock.

Recalculate availability within database transactions when a booking is confirmed or modified.

Implement comprehensive automated tests for this engine.

# 12. FOOD MENU MANAGEMENT

Catering food items must be managed separately from reusable rental equipment.

Each food item should support:

- Unique item code.
- English name.
- Sinhala name.
- Category.
- Description.
- Selling price per defined serving.
- Cost per serving.
- Active or archived status.
- Optional internal notes.

Allow the business to create its own food categories.

Examples may include rice, curries, meat, fish, vegetables, desserts, and beverages.

These are examples only and must not be treated as the client's confirmed menu.

Support creating customized catering menus by selecting individual food items.

The total plate price must be calculated from the selected food items.

Do not implement only fixed catering packages because the client's pricing depends on which food items are included in each plate.

# 13. MENU COSTING MODULE

Create a dedicated menu costing system.

The confirmed initial requirement is to enter the cost of each food item and compare it against its selling price.

For each menu item, calculate:

```text
Gross profit per serving = Selling price - Cost price

Gross margin percentage =
(Gross profit / Selling price) × 100

Markup percentage =
(Gross profit / Cost price) × 100
```

Handle zero values safely.

Allow the owner to build a catering menu and enter the expected number of guests or servings.

Calculate:

- Total selling price per plate.
- Total cost per plate.
- Estimated profit per plate.
- Total estimated food cost.
- Total catering revenue.
- Total estimated gross profit.
- Gross profit margin.

Example for testing only:

```text
Rice:        Selling price Rs. 150 | Cost Rs. 90
Chicken:     Selling price Rs. 250 | Cost Rs. 180
Vegetables:  Selling price Rs. 100 | Cost Rs. 60

Price per plate: Rs. 500
Cost per plate: Rs. 330
Estimated profit per plate: Rs. 170

For 200 guests:

Estimated revenue: Rs. 100,000
Estimated cost: Rs. 66,000
Estimated gross profit: Rs. 34,000
Gross margin: 34%
```

Support historical cost and selling-price snapshots for confirmed orders.

Changing the cost or selling price of a menu item must not silently change previously confirmed orders.

Design the architecture so that ingredient-level costing can be added later.

Do not implement full recipe management, ingredient inventory, wastage tracking, supplier management, or unit conversion systems unless the client confirms that level of costing.

Menu costing represents estimated gross profitability. Do not automatically treat estimated menu costs as actual expenses in accounting reports.

# 14. CUSTOMER MANAGEMENT

Develop a customer management module containing:

- Customer ID.
- Full name.
- Phone number.
- Optional secondary contact.
- Address.
- Optional email.
- Internal notes.
- Booking history.
- Invoice history.
- Payment history.
- Outstanding balance.

Provide customer search by name, phone number, and customer ID.

Warn about potential duplicate customers without preventing legitimate duplicate phone numbers.

Customer information is strictly for internal business use.

Do not create a customer portal or public registration system.

# 15. BOOKINGS AND ORDER MANAGEMENT

Create a unified booking module that supports:

- Catering-only orders.
- Rental-only orders.
- Combined catering and rental orders.

Each booking should support:

**Customer information**

- Existing or new customer.
- Contact information.
- Address.

**Event information**

- Event name or type.
- Event date.
- Event location.
- Required time.
- Number of guests or servings.
- Transport requirements.
- Transport charges, where applicable.
- Internal instructions.

**Rental information**

- Rental start date.
- Rental end date.
- Expected dispatch date.
- Expected return date.
- Rental items.
- Requested quantities.
- Rental prices.
- Stock availability warnings.

**Catering information**

- Selected food items.
- Number of servings.
- Price per plate.
- Cost per plate.
- Estimated gross profit.
- Special instructions.

**Financial information**

- Catering subtotal.
- Rental subtotal.
- Transport charges.
- Additional approved charges.
- Optional discounts.
- Grand total.
- Advance payments.
- Total paid.
- Outstanding balance.

Use a clear booking workflow, such as:

```text
Step 1: Customer and event
Step 2: Catering menu
Step 3: Rental equipment
Step 4: Pricing and review
Step 5: Save draft or confirm booking
```

Implement separate state models for commercial booking status, rental fulfillment status, catering fulfillment status, invoice status, and payment status.

Suggested booking lifecycle:

```text
Draft / Quotation
        ↓
Confirmed
        ↓
In Progress
        ↓
Completed / Closed
```

Cancellation must be handled through explicitly validated transitions.

Derive rental fulfillment status from actual dispatch and return quantities.

Derive payment status from financial records.

Do not use a single status field to represent unrelated operational and financial conditions.

A booking may be operationally completed while still having an outstanding customer balance.

Provide a calendar view of events, rental periods, expected dispatches, and expected returns.

# 16. DISPATCH MANAGEMENT

The client sometimes dispatches equipment in multiple trips.

Implement multiple dispatch trips for each booking.

Each trip should contain:

- Unique dispatch ID.
- Booking reference.
- Dispatch date and time.
- Item quantities.
- Optional responsible person.
- Optional vehicle or transport details.
- Notes.

Display:

- Ordered quantities.
- Previously dispatched quantities.
- Remaining quantities to dispatch.
- Currently available physical stock.

Example:

```text
Ordered: 200 plates
First dispatch: 120 plates
Second dispatch: 80 plates
Total dispatched: 200 plates
Remaining to dispatch: 0
```

Never allow:

- Dispatch quantities greater than the remaining booked quantity without an approved booking amendment.
- Negative quantities.
- Dispatch quantities greater than available physical stock.
- Dispatches for invalid or cancelled bookings.
- Duplicate stock movements caused by double-clicking or repeated IPC requests.

Use atomic database transactions.

Provide a printable internal dispatch note as a practical operational enhancement, without requiring it to be part of the official customer invoice.

# 17. RETURNS MANAGEMENT

Support multiple return trips.

Track returned equipment by item and quantity.

Each return trip should record:

- Return ID.
- Booking reference.
- Return date and time.
- Good-condition quantity.
- Damaged quantity.
- Outstanding quantity.
- Optional responsible person.
- Notes.

Track missing and lost items through dedicated incident records.

Example:

```text
Dispatched: 200 plates
First return: 120 good-condition plates
Second return: 70 good-condition plates

Total received: 190
Outstanding: 10
```

The remaining 10 items must stay outstanding until they are physically returned or formally written off as lost.

Never allow total physical returns and confirmed loss resolutions to exceed the dispatched quantity.

Handle the following conditions:

- Returned in good condition.
- Returned damaged.
- Missing but potentially recoverable.
- Confirmed lost.

Good-condition returns become available again.

Damaged returns remain unavailable until repaired, restored, or written off.

Missing items remain outstanding.

Confirmed lost items reduce physical stock through an auditable stock adjustment.

Prevent duplicate deductions and duplicate replacement charges.

# 18. MISSING, DAMAGED, AND LOST EQUIPMENT

The client charges the full price of an item when it is damaged or lost.

Store the replacement price separately from the rental price.

Create an equipment incident workflow containing:

- Booking.
- Rental item.
- Incident type.
- Quantity.
- Reported date.
- Replacement price snapshot.
- Calculated charge.
- Resolution status.
- Resolution deadline.
- Notes.

For missing equipment discovered during the relevant collection trip, support a next-day return-or-pay deadline, reflecting the client's stated policy.

Allow the owner to confirm the collection context and due date rather than assuming every second trip is automatically the final collection.

When the owner confirms a chargeable damaged or lost incident:

```text
Replacement charge =
Affected quantity × Replacement price per item
```

Add the approved charge to the booking's financial records.

Do not automatically charge an item twice.

If an item is later recovered after a charge has been recorded, provide an auditable correction or credit workflow rather than silently removing historical financial records.

# 19. RETURN ALERTS AND NOTIFICATIONS

Create offline alerts for:

- Equipment due back today.
- Equipment overdue.
- Missing items approaching their resolution deadline.
- Unresolved stock conflicts.
- Low-stock items.
- Failed backups.

Display persistent operational alerts on the dashboard.

Support native Windows notifications when the application is running.

Implement configurable reminder lead times.

The default should include due-today and overdue reminders.

Do not send repeated identical notifications continuously.

Do not require SMS, WhatsApp, email, or an external notification service.

Do not imply that alerts will appear while the computer is switched off or the application is closed unless an approved Windows background mechanism has been implemented.

Recalculate missed alerts when the application starts again.

# 20. PREMIUM INVOICE GENERATION

Build a professional branded invoice system.

Invoice numbers must follow:

```text
INV-0001
INV-0002
INV-0003
```

Allocate invoice numbers safely and atomically.

Invoice numbering must remain unique across application restarts, failed operations, and database migrations.

Issued invoice numbers must never be silently reused.

Create an invoice record for each confirmed order, with a clearly defined draft and issuance workflow.

The invoice must contain:

- Client's business logo.
- Lakshitha Catering Service business name.
- Business address.
- Business phone number.
- Invoice number.
- Invoice date.
- Customer details.
- Event details.
- Rental period where applicable.
- Selected food items.
- Catering quantities and prices.
- Rental quantities and prices.
- Transport charges.
- Damaged or lost equipment charges.
- Approved discounts or corrections.
- Grand total.
- Payments received.
- Outstanding balance.
- Terms and conditions.

Do not display internal menu cost prices or business profit on customer invoices.

Use English invoice labels while correctly supporting Sinhala item names.

Use an elegant A4 print layout with:

- Professional typography.
- Clear item tables.
- Consistent alignment.
- Clean spacing.
- Proper page breaks.
- Repeated table headers on additional pages.
- Reliable handling of long names and descriptions.

Support:

- Invoice preview.
- Save as PDF.
- Print.
- Reprint.
- Invoice history.
- Revised invoice or adjustment workflow.

Use Electron printToPDF and locally bundled fonts.

Wait for fonts and invoice content to finish loading before generating PDFs.

Store issued invoice snapshots so later changes to items, customer details, prices, or business settings do not silently change historical invoices.

The actual client logo and sample invoice have not yet been supplied. Use a neutral configurable template until they are provided.

Do not invent a business address, tax number, bank account, or official terms.

# 21. PAYMENT MANAGEMENT

Confirmed payment requirements:

- Advance payments are optional.
- There is no mandatory advance amount or percentage.
- Customers can make multiple instalment payments.
- No refundable security deposit is required.
- Supported payment methods are cash, bank transfer, and cheque.

Each payment must record:

- Payment ID.
- Booking or invoice reference.
- Customer.
- Amount.
- Payment date.
- Payment method.
- Optional transaction reference.
- Optional cheque reference.
- Payment status where relevant.
- Notes.
- Recorded by, if user accounts are enabled.

Calculate:

```text
Outstanding balance =
Net billable amount - Net applied payments
```

Support payment statuses such as:

- Unpaid.
- Partially paid.
- Paid.
- Overpaid or customer credit, if explicitly recorded.

Never silently discard an overpayment.

Require confirmation and an explicit resolution if an overpayment occurs.

Support auditable payment corrections, reversals, and refunds.

Do not permanently delete posted financial transactions.

If cheque clearance tracking is introduced, distinguish uncleared and cleared payments and document when they contribute to received cash.

All payment calculations must be consistent across bookings, invoices, customer accounts, dashboard summaries, and reports.

# 22. CANCELLATION MANAGEMENT

The client confirmed that no payment is required if the customer cancels before vegetable ordering and cooking.

Implement a cancellation workflow containing:

- Cancellation date.
- Cancellation reason.
- Preparation status.
- Existing payments.
- Approved cancellation charge, if any.
- Refund or retained payment decision.
- Notes.

Provide relevant preparation indicators such as:

- Ingredients ordered.
- Cooking started.

When cancellation occurs before either activity, default to no cancellation charge.

If the customer has already made a payment, provide a controlled refund or credit decision.

For cancellations after preparation has started, do not invent a fixed penalty or percentage. Allow an owner-approved charge until the exact policy is confirmed.

Release future reservations when a booking is cancelled.

Do not restore dispatched equipment to physical inventory until it is actually returned or formally resolved.

Preserve the cancelled booking and its financial history.

# 23. EXPENSE MANAGEMENT

Record general business expenses rather than requiring expenses to be assigned to individual events.

Default categories based on the client's answers:

- Raw materials.
- Vegetables.
- Fish.
- Chicken.
- Transport.
- Staff payments.
- Repairs.
- Electricity.
- Other expenses.

Allow custom expense categories.

Each expense should support:

- Expense ID.
- Category.
- Description.
- Amount.
- Expense date.
- Payment method, if relevant.
- Optional reference.
- Notes.
- Created and updated timestamps.

Support:

- Add and view expenses.
- Auditable corrections.
- Search.
- Date range filtering.
- Category filtering.
- Monthly expense summaries.
- Excel and PDF export.

Prevent accidental permanent deletion of historical financial records.

# 24. ACCOUNTING AND BOOKKEEPING

Develop a reliable basic bookkeeping module.

The client has requested accounting records but has not confirmed the requirement for a complete double-entry accounting system.

Implement the following confirmed baseline:

- Income ledger.
- Expense ledger.
- Cash book or cash-flow register.
- Customer outstanding balances.
- Payment history.
- Refund and reversal history.
- Monthly financial summaries.
- Date range reports.
- Excel exports.
- PDF exports.

Distinguish clearly between:

- Amounts invoiced.
- Payments actually received.
- Outstanding receivables.
- Refunds.
- Expenses paid.
- Estimated menu profitability.
- Net cash result.

Use:

```text
Net cash result =
Payments received - Refunds paid - Actual expenses paid
```

Ensure monthly income is calculated using relevant payment dates, not simply booking dates.

Do not count both an invoice and its payment as income in the same cash-based report.

Do not count estimated menu costing as an actual paid expense.

Do not present cash-based financial summaries as audited or statutory profit and loss statements.

Provide exports suitable for handing over to the client's accountant.

Do not implement statutory tax filing, payroll, VAT calculation, bank reconciliation, balance sheets, or full double-entry accounting unless separately confirmed.

# 25. REPORTING MODULE

Create usable reports with real database queries.

Include:

- Monthly income report.
- Monthly expense report.
- Monthly net cash report.
- Outstanding payments report.
- Customer balance report.
- Booking report.
- Equipment rental report.
- Available stock report.
- Overdue returns report.
- Damaged and lost equipment report.
- Menu costing and estimated profitability report.
- Payment method breakdown.

Support relevant filters:

- Date range.
- Month.
- Year.
- Customer.
- Category.
- Item.
- Booking status.
- Payment status.

Export appropriate reports to Excel using ExcelJS and to PDF using local document templates.

Exports must contain meaningful headings, date ranges, totals, currency formatting, and readable layouts.

Ensure Sinhala data displays correctly in exports.

# 26. DATABASE DESIGN

Design a normalized relational SQLite database.

At minimum, evaluate and implement the following tables:

```text
schema_migrations
business_settings
categories
items
stock_movements
menu_categories
menu_items
customers
bookings
booking_items
booking_status_history
booking_overrides
dispatch_trips
dispatch_trip_items
return_trips
return_trip_items
item_losses
invoices
invoice_lines
invoice_adjustments
payments
expense_categories
expenses
activity_logs
backup_logs
```

Add other tables only where technically necessary.

Optional authentication-related tables must not be mandatory unless user accounts are enabled.

Database requirements:

- Foreign key constraints.
- Unique constraints.
- Appropriate indexes.
- Check constraints.
- Explicit transaction boundaries.
- Versioned schema migrations.
- Referential integrity.
- Safe historical snapshots.
- Reliable timestamps.
- Non-destructive upgrade procedures.

Enable SQLite foreign keys for every relevant database connection.

Evaluate and configure WAL mode and busy timeout appropriately.

Represent monetary values using integer minor units or another exact monetary representation.

Do not use floating-point arithmetic for critical currency calculations.

Define a consistent policy for money rounding.

Store business dates separately from precise event timestamps where appropriate.

Use Asia/Colombo business date boundaries for date-based reports and notifications.

Never rely exclusively on renderer-side validation.

Create an entity relationship diagram using Mermaid and document important database constraints and relationships.

# 27. ELECTRON SECURITY

Follow secure Electron development practices.

Enforce:

- `contextIsolation: true`
- `nodeIntegration: false`
- Renderer sandboxing where compatible.
- Explicitly restricted preload APIs.
- Strict IPC channel definitions.
- IPC sender validation.
- Payload schema validation.
- Content Security Policy.
- Navigation restrictions.
- Safe handling of file paths.
- Prevention of arbitrary command execution.
- Parameterized SQL queries.
- Safe HTML rendering.
- Protection against stored XSS.
- Restricted external URL handling.

Never expose:

- The full Node.js API.
- The full filesystem API.
- Raw database access.
- Arbitrary SQL execution.
- Generic unrestricted IPC methods.

Do not expose `ipcRenderer` directly to the renderer process.

Validate every sensitive operation in the main process.

Use a single-instance application lock to prevent accidental simultaneous application instances from interfering with database operations and backup restoration.

Store business records under a dedicated application data directory, not the installation directory.

If authentication is enabled:

- Store passwords using a suitable password hashing algorithm.
- Do not store plaintext passwords.
- Do not include default production credentials.
- Implement secure initial account setup.

The client has not confirmed separate staff accounts. Keep authentication optional and document the security implications of shared-computer access.

# 28. BACKUP AND RESTORE SYSTEM

This is a critical production requirement.

The client requires daily backups and continuously updated cloud backup copies.

The application must remain fully operational without internet access.

Use the following architecture:

```text
Live SQLite database
        ↓
Consistent SQLite backup snapshot
        ↓
Validated local backup
        ↓
Optional configured cloud-synced folder
        ↓
OneDrive / Google Drive desktop client
        ↓
Cloud storage when internet is available
```

Never synchronize the live database file directly.

Implement:

**Automatic backups**

- Daily automatic backups.
- Change-triggered backups with a configurable debounce period, initially around two minutes.
- Backup checks when the application starts.
- A final dirty-data backup during controlled application shutdown where practical.
- Configurable retention policies.
- Prevention of overlapping backup jobs.

**Manual backups**

- One-click backup.
- User-selected destination.
- USB and external drive support.

**Cloud backup**

- Configurable destination folder.
- Support for OneDrive or Google Drive desktop synchronized folders.
- Local operation when internet is unavailable.
- Retry failed copy operations.
- Clear backup status.

The application may confirm that a valid backup file was copied to the synchronized folder.

It must not falsely claim that the cloud provider has successfully uploaded the file unless that status has been independently verified.

Do not require direct cloud API integration for the initial version.

**Backup integrity**

Use SQLite's supported backup mechanism to create consistent snapshots while the database is active.

Do not perform unsafe raw file copies of an actively used database.

Validate backups using appropriate SQLite integrity checks.

Include necessary locally stored business assets, settings, and historical invoice data in the backup strategy.

Use backup metadata containing:

- Creation timestamp.
- Application version.
- Schema version.
- Integrity or checksum information.

Consider the confidentiality of customer and financial records stored in cloud backups. Document access permissions, backup encryption options, and recovery-key responsibilities.

**Restore workflow**

- Select backup.
- Validate backup format and integrity.
- Check schema compatibility.
- Display backup information.
- Confirm replacement of current business data.
- Create a safety backup of current data.
- Stop or coordinate database operations.
- Restore safely.
- Reopen the database.
- Apply compatible migrations where necessary.
- Verify integrity.
- Roll back safely if restoration fails.

Backups must survive application upgrades and uninstallations unless the user explicitly chooses to remove them.

Test restoration using a separate application data directory and, before handover, a different Windows computer.

Do not claim that backup scheduling works when the computer is powered off.

# 29. APPLICATION SETTINGS

Provide a settings module for:

- Business name.
- Business logo.
- Address.
- Telephone number.
- Invoice terms and conditions.
- Currency display.
- Invoice numbering configuration, subject to uniqueness.
- Default reminder preferences.
- Low-stock configuration.
- Backup destination.
- Backup frequency.
- Backup retention.
- Printer configuration where practical.
- Optional authentication configuration.

Implement an initial setup wizard.

The wizard should allow the client to configure the business identity, backup location, and operational preferences without editing source code.

All application settings must persist across restarts.

# 30. ACTIVITY LOG AND DATA SAFETY

Maintain an activity log for important actions:

- Booking creation and confirmation.
- Booking changes.
- Stock conflict overrides.
- Stock adjustments.
- Dispatches.
- Returns.
- Damaged and lost equipment.
- Invoice issuance and corrections.
- Payments and reversals.
- Expense corrections.
- Cancellations.
- Backup operations.
- Restore operations.
- Settings changes.

Record:

- Action type.
- Entity type and reference.
- Timestamp.
- Relevant previous and new values.
- Reason, where applicable.
- User or workstation context.

Do not store passwords, secrets, or unnecessary sensitive data in logs.

Critical business operations must be atomic.

If an operation fails midway, the database must remain in a valid state.

Use transaction rollback and meaningful user-facing error messages.

Provide local technical logs with controlled retention for debugging.

# 31. PERFORMANCE AND RELIABILITY

Optimize the application for a normal Windows office computer.

Requirements:

- Fast application startup.
- Responsive navigation.
- Efficient search.
- Indexed database queries.
- No unnecessary full-table scans.
- Pagination or virtualization when appropriate.
- No repeated expensive database calls.
- No unnecessary heavy runtime dependencies.
- No long-running PDF, export, or backup operation freezing the interface.
- Proper cleanup of windows, timers, listeners, and database resources.

Move expensive operations away from the UI-critical path where necessary.

Handle:

- Unexpected application shutdown.
- Windows restart.
- Power interruption.
- Missing backup folder.
- Full disk.
- Database connection failure.
- Invalid input.
- Printer failure.
- Missing logo assets.
- Cloud folder unavailability.

Never automatically replace a damaged production database with an empty database.

Provide a safe recovery workflow.

# 32. TESTING STRATEGY

Implement automated unit, integration, and end-to-end tests.

Use isolated temporary databases and synthetic test data.

Never use real client records in automated testing.

At minimum, verify:

**Inventory and bookings**

- Create and edit rental items.
- Reserve stock upon customer confirmation.
- Draft bookings do not reserve stock.
- Overlapping and non-overlapping bookings.
- Multiple overlapping date ranges.
- Peak simultaneous demand calculation.
- Inclusive date boundaries.
- Stock shortage warnings.
- Authorized shortage overrides.
- Cancellation releasing reservations.
- Booking modification recalculating availability.
- Overdue equipment reducing available physical stock.
- Historical price snapshots.
- No negative physical inventory.

**Dispatch and returns**

- Multiple dispatch trips.
- Multiple return trips.
- Partial dispatch.
- Partial return.
- Excess dispatch rejection.
- Excess return rejection.
- Damaged items unavailable for rental.
- Missing items remaining outstanding.
- Lost items reducing inventory.
- Duplicate incident charge prevention.

**Catering and costing**

- Price per plate.
- Cost per plate.
- Guest quantity calculation.
- Estimated gross profit.
- Margin and markup calculations.
- Zero cost and zero selling price.
- Historical cost preservation.

**Financial operations**

- Booking without an advance.
- Partial payments.
- Multiple instalments.
- Outstanding balance calculation.
- Overpayment handling.
- Refunds and reversals.
- Cancellation before preparation.
- Cancellation after preparation.
- Monthly accounting calculations.
- Prevention of duplicate financial entries.

**Invoices**

- Unique invoice numbering.
- Invoice PDF generation.
- Multi-page invoice layouts.
- Sinhala font rendering.
- Historical invoice preservation.
- Replacement charges.
- Payments and outstanding balances.

**Backup and restore**

- Automatic backup.
- Manual backup.
- Consistent active-database snapshot.
- Missing cloud folder.
- Offline operation.
- Restore from valid backup.
- Rejection of corrupted backup.
- Restore failure rollback.
- Schema compatibility.
- Restoration of assets and settings.

**Application security**

- Unauthorized IPC requests.
- Invalid IPC payloads.
- SQL injection attempts.
- Stored XSS attempts.
- Unsafe file paths.
- Restricted renderer capabilities.
- Repeated request protection.

**Desktop application**

- First-time installation.
- Initial setup.
- Application restart.
- Data persistence.
- Offline functionality.
- Windows installer upgrades.
- Database migration preservation.
- Windows printing.
- Correct display at target resolutions.

Use automated screenshots or visual inspection to evaluate the finished interface.

Do not mark tests as passed unless they have actually been executed successfully.

# 33. DEMONSTRATION AND DEVELOPMENT DATA

Provide a separate development-only seed mechanism.

Include realistic synthetic examples of:

- Rental categories.
- Rental equipment.
- Food items.
- Customers.
- Upcoming events.
- Confirmed bookings.
- Overlapping bookings.
- Partial returns.
- Payments.
- Expenses.
- Menu costing.

Make development data useful for reviewing all system workflows.

Never seed demonstration records automatically into a production installation.

Production must start with a clean database, standard configurable expense categories, and the initial setup wizard.

Do not invent the client's actual inventory, prices, customers, or financial records.

# 34. WINDOWS INSTALLER AND DISTRIBUTION

Use electron-builder to generate a professional Windows installer.

Produce:

- Windows 11 x64 application build.
- NSIS `.exe` installer.
- Application icon.
- Start Menu shortcut.
- Desktop shortcut.
- Application version information.
- TriVista Labs publisher metadata.

Ensure better-sqlite3 and other native dependencies are correctly rebuilt and packaged for the selected Electron runtime.

Include required resources, fonts, templates, database migrations, and local assets.

The client must not need to install Node.js, npm, Python, a database server, or a development environment.

The application must run directly after installation.

Implement safe upgrade behavior:

- Preserve existing databases.
- Preserve settings.
- Preserve invoice history.
- Preserve backups.
- Run migrations safely.
- Create a pre-migration backup.
- Prevent accidental downgrades to incompatible schemas.

Document code-signing requirements. If a signing certificate is unavailable, identify Windows SmartScreen warnings as a deployment limitation rather than claiming the installer is signed.

If the current development environment cannot build or test the Windows installer natively, provide the required Windows build commands and explicitly identify the remaining verification steps.

# 35. OUT-OF-SCOPE FEATURES

Do not implement the following without explicit approval:

- Public website.
- Customer mobile application.
- Customer self-service portal.
- Multi-computer synchronization.
- Online booking portal.
- Cloud-hosted database.
- SaaS subscription management.
- SMS notifications.
- WhatsApp integration.
- Online payment gateway.
- Advanced ERP functionality.
- Full double-entry accounting.
- Automated tax filing.
- Payroll.
- Supplier procurement management.
- Raw ingredient inventory.
- Full recipe management.
- Unnecessary AI features.

Cloud backup snapshots are permitted. Live cloud synchronization of business records between multiple devices is not part of the initial scope.

# 36. PENDING CLIENT CONFIRMATIONS

The following details remain unconfirmed or unavailable:

1. Complete rental inventory list.
2. Actual stock quantities.
3. Rental and replacement prices.
4. Low-stock thresholds.
5. Exact menu items and prices.
6. Actual food item costs.
7. Business logo and contact details.
8. Sample invoice.
9. Exact return reminder timing.
10. Detailed cancellation rules after preparation begins.
11. Whether separate user accounts are needed.
12. Preferred cloud backup provider.
13. Cloud backup retention and confidentiality requirements.
14. Whether ingredient-level menu costing is required.
15. Whether advanced accounting is required.
16. Exact food serving and quantity conventions.

Implement configuration support and safe baseline behavior where possible.

Record all outstanding decisions in `docs/CLIENT_CONFIRMATIONS.md`.

Do not expand the commercial scope silently.

Distinguish between confirmed features and suggested enhancements.

# 37. DEVELOPMENT PHASES

Execute development in the following order.

## Phase 0 — Discovery and Planning

- Inspect the repository.
- Read the source PDFs and actual form answers.
- Extract confirmed requirements.
- Identify conflicts.
- Create requirements traceability.
- Design the architecture.
- Design database entities.
- Define state machines.
- Define business invariants.
- Prepare UI/UX plans.
- Prepare implementation and testing plans.

## Phase 1 — Application Foundation

- Electron setup.
- Secure preload bridge.
- Main and renderer architecture.
- SQLite integration.
- Migrations.
- Application configuration.
- Local fonts.
- Design system.
- Navigation.
- Initial setup wizard.
- Logging.
- Error handling.

## Phase 2 — Core Business Records

- Categories.
- Rental inventory.
- Stock movements.
- Customers.
- Food menu.
- Menu costing.

## Phase 3 — Booking Engine

- Booking creation.
- Catering and rental order composition.
- Availability engine.
- Confirmation and reservation rules.
- Stock shortage overrides.
- Calendar.
- Cancellation workflows.

## Phase 4 — Rental Operations

- Dispatch trips.
- Return trips.
- Damaged and lost equipment.
- Missing-item resolution.
- Return alerts.

## Phase 5 — Financial Operations

- Invoices.
- PDF generation.
- Payments.
- Refunds and corrections.
- Expenses.
- Accounting records.
- Excel and PDF exports.

## Phase 6 — Dashboard and Reporting

- Business summaries.
- Financial charts.
- Operational alerts.
- Stock and booking reports.
- Outstanding payment reports.

## Phase 7 — Backup and Recovery

- Local snapshots.
- Automatic scheduling.
- Manual backup.
- Cloud-synced folder integration.
- Restore.
- Integrity verification.
- Recovery testing.

## Phase 8 — Production Hardening

- Full security review.
- Database integrity review.
- Business logic review.
- Performance optimization.
- UI/UX polish.
- Automated testing.
- Offline verification.
- Bug fixing.

## Phase 9 — Packaging and Handover

- Windows installer configuration.
- Production build.
- Installation and upgrade testing.
- User documentation.
- Administrator documentation.
- Backup and restore guide.
- Client acceptance checklist.
- Final development report.

Do not stop after creating the architecture or implementation plan.

Proceed with actual implementation phase by phase.

After completing each phase:

1. Run relevant tests.
2. Fix discovered problems.
3. Update `docs/PROJECT_STATUS.md`.
4. Update requirements traceability.
5. Document outstanding risks.
6. Proceed to the next phase if no critical blocker exists.

# 38. SUBAGENT STRATEGY

Use specialized subagents where supported.

Suggested responsibilities:

**Requirements Agent**

Validate the implementation against the original client documents.

**Architecture Agent**

Review modular architecture, IPC contracts, dependencies, and maintainability.

**Database Agent**

Review schema design, migrations, transactions, inventory calculations, and data integrity.

**UI/UX Agent**

Review workflows, interface consistency, accessibility, and desktop usability.

**Security Agent**

Review Electron security, IPC validation, local data handling, dependencies, and filesystem operations.

**Financial Logic Agent**

Review payment calculations, pricing, accounting, refunds, and invoice consistency.

**QA Agent**

Identify edge cases, create tests, and verify complete business workflows.

**Deployment Agent**

Review Windows packaging, native dependencies, installation, upgrades, and recovery.

Use parallel agents for independent tasks.

The lead agent must verify and integrate all outputs.

Do not accept an agent's completion claim without examining its actual implementation or review evidence.

# 39. DEFINITION OF DONE

The project is complete only when:

- All confirmed core modules are implemented.
- Every important button and form works.
- All core features operate without internet.
- The SQLite database persists records across restarts.
- Date-based availability calculations are correct.
- Stock shortage overrides are auditable.
- Physical inventory cannot become negative.
- Multi-trip dispatch and returns work correctly.
- Menu costing calculations are accurate.
- Invoices generate correctly.
- Sinhala names display and print correctly.
- Payments and expenses produce consistent accounting reports.
- Historical financial data is preserved.
- Backup and restore have been tested.
- Security checks have been completed.
- Critical automated tests pass.
- A Windows installer has been generated and verified in the appropriate environment.
- User and deployment documentation is available.
- Unconfirmed requirements and remaining limitations are explicitly documented.

Do not classify the project as ready for client handover if critical Windows installation, printing, recovery, financial, or inventory tests have not been completed.

# 40. REQUIRED FINAL DELIVERABLES

Provide:

1. Complete application source code.
2. Database schema and migrations.
3. Secure desktop architecture.
4. Fully functional business modules.
5. Production-ready UI/UX.
6. Windows installer configuration and executable where build tooling permits.
7. Automated test suite.
8. Test execution report.
9. Security review report.
10. Installation guide.
11. User manual.
12. Backup and restore guide.
13. Client acceptance checklist.
14. Outstanding requirements report.
15. Final technical handover report.

The final implementation report must include:

- Features completed.
- Files and modules created.
- Architectural decisions.
- Database design summary.
- Test results.
- Security findings.
- Known limitations.
- Pending client confirmations.
- Development commands.
- Production build commands.
- Windows installation instructions.
- Remaining manual verification tasks.

# 41. CONTEXT MANAGEMENT AND CONTINUATION

Create a root-level `CLAUDE.md` containing persistent project instructions.

Include:

- Project purpose.
- Technology stack.
- Architectural boundaries.
- Business rules.
- Database invariants.
- Security requirements.
- Testing commands.
- Development conventions.
- Scope restrictions.
- Git restrictions.
- Relevant documentation references.

Keep `docs/PROJECT_STATUS.md` continuously updated.

It must contain:

- Current development phase.
- Completed tasks.
- Remaining tasks.
- Outstanding bugs.
- Pending decisions.
- Test status.
- Next implementation steps.

When context becomes limited or a new development session starts, read these files and continue from the actual repository state.

Do not unnecessarily regenerate completed modules or repeat the entire project.

# 42. START EXECUTION

Begin by inspecting the current project directory and reading all client requirement documents, including the PDF form fields.

Perform requirements engineering and architecture planning first.

Then implement the application systematically according to the defined development phases.

Make reasonable, documented technical decisions where necessary, but do not invent unconfirmed client policies.

Prioritize business correctness, data integrity, offline reliability, usability, security, and long-term maintainability over superficial visual complexity.

Remember:

This application will manage real customer orders, real rental inventory, real payments, and real business accounting records.

A visually attractive application with incorrect business logic is unacceptable.

Deliver a genuinely functional commercial desktop application that TriVista Labs can confidently install, maintain, and hand over to Lakshitha Catering Service.

Start now.
