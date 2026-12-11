# 0010. Dependencies and versions
Status: Accepted
Date: 2026-12-08

| Package | Why | Notes |
|---|---|---|
| electron 45.6.1 | SR 2 | Newest supported line with several minor releases behind it |
| better-sqlite3 13.2.0 | SR 2 | Node-API build: one prebuilt binary loads in both Node 22 and Electron 45, so there is no compiler and no rebuild step, and tests use the real driver |
| exceljs 4.4.0 | SR 2 | Only `lib/doc/workbook.js` is imported. Loading it brings `jszip`, `fast-csv`, `saxes`, `readable-stream`, `dayjs` and `uuid`, which ship. The streaming reader and writer (`archiver`, `unzipper`, `tmp`) are never loaded, also not while a file is written (checked 2026-12-09), and `electron-builder.yml` leaves them out of the installer; the packaged self-test builds a workbook. Patched versions of `unzipper`, `uuid` and `glob` are forced with npm overrides |
| zod 4.6.7 | Strict payload schemas | No dependencies |

Development only: electron-builder, Playwright, ESLint, and the Fontsource and Lucide packages that font and icon files are copied from.

Runtime dependencies: 3. `npm audit --omit=dev` on 2026-12-08: 0 vulnerabilities.

**Fonts:** Inter (interface), Source Serif 4 (titles) and Noto Sans Sinhala, all under the SIL Open Font License, bundled with their licences.

**Verification:** Spike on 2026-12-08: the same `win32-x64.node` opened a database in Node 22.23.1 and in Electron 45.6.1.
