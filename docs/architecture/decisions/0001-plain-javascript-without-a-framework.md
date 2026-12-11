# 0001. Plain JavaScript modules, no UI framework, no bundler
Status: Accepted
Date: 2026-12-08

**Context:** SR 2 names HTML, CSS and JavaScript. The app is offline (S-01), has about 25 screens and will be maintained by a small team for years.

**Decision:** ES modules everywhere (`"type": "module"`). The renderer loads source files directly through the app protocol. The DOM is built with a small `h(tag, props, ...children)` helper that only ever sets text, never HTML. The preload script is one CommonJS file, because sandboxed preloads cannot import. JSDoc documents contracts.

**Alternatives:** React, Vite and TypeScript. They would add a build step, about 100 packages and a framework upgrade cycle, for screens that are mostly lists and forms. Types are the real loss. Strict schemas at the IPC boundary and integration tests through the same registry cover the risky part.

**Consequences:** No build step and what runs is what is in the repository. Stored XSS is prevented by construction, and ESLint forbids `innerHTML`. Shared UI behaviour must live in components, or screens will drift apart.

**Verification:** ESLint rules, and the hostile-text end-to-end test.
