# 0002. One registry for every operation
Status: Accepted
Date: 2026-12-08

**Context:** S-02. Each IPC method is an entry point that could skip validation, the sign-in check or error mapping.

**Decision:** Modules define operations as `define('module:action', strictSchema, run)` in `src/main/ipc/`. `registry.call` is the only path to them. It validates, checks setup and sign-in, calls one service method and returns `{ ok, data }` or `{ ok, error: { code, message, details } }`. A thin Electron adapter adds the sender check. Tests call the same registry without Electron.

**Alternatives:** Handlers registered one by one with `ipcMain.handle`. Nothing would stop one of them from leaving a step out.

**Consequences:** Integration tests cover validation as well as rules. The preload lists channel names again, so a contract test compares the two lists.

**Verification:** `tests/integration/*`, and the preload contract test.
