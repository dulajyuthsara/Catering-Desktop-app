---
name: electron-security
description: Secures and audits the Electron application, covering context isolation, sandboxing, preload APIs, IPC validation, CSP, navigation limits, stored XSS, SQL injection, filesystem access, dependencies and customer data. Use when creating windows, preload code or IPC methods, rendering user-entered text, handling file paths, or reviewing any change for security.
---

# Electron Security

## Purpose
Stop a mistake in the interface, a pasted string or a tampered file from reaching the database, the filesystem or customer data.

## When to use
Any work on windows, preload, IPC, HTML rendering (including invoices), file dialogs, backup import, dependencies or local access control. Always in a security review.

## Scope and responsibilities
In: Electron hardening, input trust, data exposure, dependency risk, local access.
Out: backup mechanics (`backup-disaster-recovery`), installer signing (`windows-deployment`).

## Relevant requirements
SR section 5 (data safety, activity log, optional login), Q27 (shared computer), and customer names, phones and addresses (Q6) stored locally and copied to a cloud folder (Q28).

**Threats that matter here:** hostile or accidental markup in names and notes that later renders in a screen or PDF; a crafted backup file; staff seeing or changing what they should not; a lost computer or exposed cloud folder; a compromised npm package. Remote attackers matter less, because the app loads no remote content, and it must stay that way.

## Required input
The code or design under review, the IPC contract list, window configuration, and the dependency manifest.

## Standards
**Windows**
- Set `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` and `webSecurity: true` explicitly, for every window, including hidden print windows.
- Serve pages from the packaged app through a registered custom protocol. Resolve each path and reject anything outside the renderer folder.
- Deny new windows with `setWindowOpenHandler`, block `will-navigate` to anything but app pages, block `<webview>`, and refuse all permission requests by default.
- Set a CSP without `unsafe-inline` or `unsafe-eval` for scripts. Start with `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- In packaged builds, disable DevTools and review Electron fuses (`RunAsNode`, `NODE_OPTIONS`, inspect arguments, ASAR integrity, load only from ASAR).

**Preload and IPC**
- Expose one function per operation. Validate every payload in the main process against a strict schema with types, lengths, ranges and allowed values, and reject unknown keys.
- Check `event.senderFrame` against the app's own origin in the shared handler wrapper.
- The renderer sends IDs and business values, never SQL, table names, sort fragments or raw paths.

**Output and queries**
- Render user text with `textContent` or an escaping template. Never pass stored data to `innerHTML`. The invoice template is HTML, so it needs the same escaping.
- Use bound parameters for all values. Choose sort columns from a fixed map.

**Files**
- The main process opens file dialogs and keeps the chosen path. Generate file names from IDs, not customer text.
- Treat a selected backup as untrusted: validate it as described in `backup-disaster-recovery` before use.
- Accept logos by content check (PNG or JPEG) and size limit. Reject SVG, which can carry script.

**Data**
- Log IDs and error codes, not phone numbers, addresses or full records.
- If logins are approved (PC-15), hash passwords with a memory-hard function such as Node's `crypto.scrypt`, with a unique salt for each user.
- Be honest about limits: anyone with access to the Windows account can copy an unencrypted SQLite file. Recommend BitLocker or device encryption and a screen lock.

## Business rules and invariants
S-02, S-03, S-06, S-08, F-13. **Prohibited, with no exceptions for development:** exposing raw `ipcRenderer` or a generic `invoke(channel, ...)`; unrestricted Node.js in the renderer; SQL from the renderer; switching off a protection to fix an error; plaintext passwords; hardcoded production credentials; remote scripts or fonts.

## Workflow
1. List the trust boundaries the change crosses: user input, file, IPC, rendered HTML, SQL, cloud folder.
2. Apply the standards at each one.
3. Try to break it: wrong types, unknown keys, oversized text, markup, path traversal, calls in the wrong state.
4. Review with `.claude/skills/electron-security/references/security-review-checklist.md`.

## Edge cases
- A hidden window for PDF output created without the hardened defaults. Use one window factory.
- A preload that returns the IPC event object, which leaks its `sender`.
- Pasted rich text, very long Sinhala strings, and right-to-left control characters.
- Error messages that reveal paths or SQL.
- Formula-like text in exports: write it as a text cell so that Excel does not evaluate it.

## Security considerations
This whole skill is one. When convenience conflicts with a rule here, keep the rule and escalate.

## Testing requirements
Tests that invalid, oversized and unknown-key payloads are rejected; that an unexpected sender is refused; that markup in a customer name appears as text on screen **and** in the PDF; that navigation and new windows are blocked; and a dependency audit run and recorded for each release.

## Verification checklist
- [ ] The review checklist is complete, with evidence for each line.
- [ ] Every channel has a schema, a sender check and a negative test.
- [ ] No remote resource loads with the network on, and nothing breaks with it off.
- [ ] No secrets or customer data in code, logs, fixtures or the public repository.

## Definition of done
No open Critical or High finding, accepted risks are recorded with an owner, and the security gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `.claude/skills/electron-security/references/security-review-checklist.md`
- `docs/ai/BUSINESS_INVARIANTS.md`; Electron's official security tutorial for the installed version

## Expected output
Hardened code, or a findings report in the format defined by `code-quality-review`.
