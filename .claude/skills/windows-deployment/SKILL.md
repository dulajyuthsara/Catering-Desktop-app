---
name: windows-deployment
description: Packages and verifies the Windows 11 application with electron-builder and NSIS, including the better-sqlite3 native module, resources, data directories, code signing and SmartScreen, safe upgrades, migrations and uninstall. Use when configuring builds, producing or testing an installer, or deciding install and data locations.
---

# Windows Deployment

## Purpose
Deliver one normal installer that works on the client's computer, and that can be upgraded or removed without touching business data.

## When to use
Build configuration, native module problems, resources, install and data locations, upgrades, uninstall, signing, or release verification.

## Scope and responsibilities
In: packaging, installer, upgrade and uninstall behaviour, release evidence.
Out: publishing or sending installers (needs authorization), migration content (`sqlite-database`), backup mechanics (`backup-disaster-recovery`).

## Relevant requirements
Q26 and Q27 (Windows 11, one shared computer), SR 5 (normal installer, desktop shortcut, offline), PD 7 (installation, training, guide). The client installs no Node.js, Python, npm or database server.

## Required input
App and Electron versions, target architecture (x64 unless the client's computer says otherwise), icon, data directory decision (PC-25), signing decision, and the previous installer for upgrade tests.

## Standards
**Data and program are separate.** Program files are replaceable. Business data lives in the application data directory and is never inside the install folder.

**PC-25 decides the location.** Electron's default `userData` is per Windows account. If staff use separate accounts, each would see an empty system. Then a shared folder, for example under `%ProgramData%`, with deliberate permissions is needed, together with protection against two signed-in users opening it at once. Do not fix this before the answer.

**Identity is permanent.** `appId`, product name and data folder name decide where data is found after an upgrade. Set them once and treat a change as a data migration.

**Native module.** Rebuild better-sqlite3 for the exact Electron version and architecture, with `electron-builder install-app-deps` or `@electron/rebuild`. Make sure its `.node` file is unpacked from the ASAR archive. A development run proves nothing about the packaged app: start the packaged build and write a record.

**Resources.** Bundle fonts with licences, templates, migrations and icons. Resolve them relative to the packaged app, never to the working directory.

**NSIS.** Desktop and Start Menu shortcuts, a clear product name and version, and a multi-size `.ico`. Choose per-user or per-machine together with PC-25. Keep `deleteAppDataOnUninstall` false. No custom script may delete the data folder.

**Signing and SmartScreen.** An unsigned installer shows a SmartScreen warning, and a new certificate may still need reputation. Report the real signing state. Document the steps the client will see. Never advise turning off Windows security. Keep certificates and passwords out of the repository.

**Upgrade.** Offline, by running a newer installer. No auto-update service unless approved. The first start after an upgrade makes a verified backup, migrates, then checks (S-04). An older app must refuse a newer database.

**Uninstall** keeps data, and the guide says where it is. Reinstalling finds it again.

## Business rules and invariants
S-01, S-04, S-06, S-07, S-10.

## Workflow
1. Confirm versions, identity and data location.
2. Build from a clean checkout with the lockfile.
3. Inspect the output: native module, fonts, migrations present; no tests, sample databases or secrets.
4. Verify level by level, below, and record each.
5. Prepare release notes with checksum, known limits and rollback steps.

**Verification levels.** Never report a level that was not reached.

| Level | Means | Does not prove |
|---|---|---|
| 1. Build | Installer produced without errors | That it runs |
| 2. Packaged app | Unpacked build starts, writes, prints a PDF, backs up | Installation |
| 3. Installation | Installed on a **clean** Windows 11 machine or VM without development tools; upgrade and uninstall tested | The client's environment |
| 4. Client acceptance | Works on the client's computer, with their printer, accounts and cloud folder, accepted by them | |

## Edge cases
- App running during an upgrade; antivirus holding files; restart needed.
- User without administrator rights. Windows account names with spaces or Sinhala letters, which affect paths.
- Documents redirected to OneDrive.
- Upgrade skipping several versions. Migration failure after upgrade: the old installer plus the pre-migration backup must work.
- Wrong date on the client's computer. 125% or 150% scaling.

## Security considerations
Build only from reviewed sources and the lockfile. Publish a SHA-256 for each installer. Remove DevTools and debugging switches from releases. Request administrator rights only if the install mode needs them.

## Testing requirements
Level 2 for each packaging change. Level 3 before any release: install, first run, core journey offline, restart, upgrade from the previous version with data, uninstall, reinstall with data intact.

## Verification checklist
- [ ] Clean machine with no Node.js, Python or build tools.
- [ ] Database write, Sinhala PDF, Excel export, notification and backup work in the packaged app.
- [ ] Record totals equal before and after the upgrade.
- [ ] Data present after uninstall and reinstall.
- [ ] Highest level reached is stated, and so is the signing state.

## Definition of done
The claimed level has evidence (machine, Windows build, date, results), limits are documented, and the release gate in `docs/ai/QUALITY_GATES.md` passes.

## References
- `docs/ai/QUALITY_GATES.md`, `docs/ai/PENDING_CONFIRMATIONS.md` (PC-25)
- `.claude/skills/backup-disaster-recovery/references/backup-restore-procedures.md`
- electron-builder documentation for the installed version

## Expected output
Configuration changes, installer path with checksum, verification level with evidence, known limits and rollback steps.
