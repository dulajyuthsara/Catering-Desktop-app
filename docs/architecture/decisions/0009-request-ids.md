# 0009. Every create operation carries a request ID
Status: Accepted
Date: 2026-12-08

**Context:** A double click, a slow disk or a restart must not create two payments or two trips.

**Decision:** The form creates a UUID when it opens. `context.once` stores it with the result in `processed_requests`, inside the same transaction. The same ID with the same content returns the first result. The same ID with different content is refused.

**Alternatives:** A unique column on each table. That means the same code many times, and it cannot return the first result.

**Consequences:** A form must create a new ID after a successful save.

**Verification:** Double submission tests for each create operation, including after a restart.
