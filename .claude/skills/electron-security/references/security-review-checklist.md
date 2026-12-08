# Electron Security Review Checklist

Mark each line **Pass**, **Fail**, **N/A** or **Not checked**, with a file and line or a test as evidence. "Not checked" is an acceptable answer; a guessed Pass is not.

## Windows and content
- [ ] Every `BrowserWindow` uses the shared factory. Search for `new BrowserWindow`.
- [ ] `contextIsolation`, `sandbox` and `webSecurity` are true; `nodeIntegration` is false. No override anywhere.
- [ ] No `allowRunningInsecureContent`, `experimentalFeatures` or `webviewTag`.
- [ ] Pages load only from the app protocol, and path traversal is rejected.
- [ ] CSP is present in the packaged app and forbids inline and evaluated script.
- [ ] `setWindowOpenHandler` denies; `will-navigate` is restricted; `will-attach-webview` is blocked.
- [ ] Permission requests are denied by default.
- [ ] `shell.openExternal` and `shell.openPath` receive only fixed or validated targets.
- [ ] No remote script, style, font or image. Search for `http://`, `https://` and `//cdn`.

## Preload and IPC
- [ ] `ipcRenderer` is never exposed, directly or through a generic channel argument.
- [ ] Each exposed function maps to one operation.
- [ ] All handlers go through the wrapper that checks sender, schema and errors. Search for direct `ipcMain.handle` and `ipcMain.on`.
- [ ] Schemas reject unknown keys and bound string length, number range and array size.
- [ ] Quantities and money are checked as safe integers in the allowed range.
- [ ] Services recheck state and stock instead of trusting renderer values.
- [ ] Event subscriptions pass data only, not the IPC event.

Example of a **Critical** finding:

```js
contextBridge.exposeInMainWorld('electron', { ipcRenderer });             // unsafe
contextBridge.exposeInMainWorld('api', {
  invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),     // also unsafe
});
```

Any script running in the page could call every channel, including restore and settings. Replace it with one named function per operation, and validate the sender and payload in the main process. An allowlist of channel names in the preload helps but does not replace validation in the main process.

## Database
- [ ] No SQL built by joining or interpolating strings with input. Search for template literals passed to `prepare` or `exec`.
- [ ] Sort and filter fields come from a fixed map.
- [ ] `LIKE` input escapes `%` and `_`.
- [ ] Extension loading is not enabled.

## Rendering
- [ ] No stored value reaches `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write`.
- [ ] The invoice and report templates escape every field, including notes and Sinhala names.
- [ ] Tested with `<img src=x onerror=alert(1)>` and `"><script>` as a customer name, item name and note.

## Files and backups
- [ ] The renderer never supplies a raw path for reading, writing or deleting.
- [ ] Output file names cannot contain separators, `..` or reserved Windows names.
- [ ] The logo is checked by content and size; SVG is refused.
- [ ] A selected backup is validated before it replaces anything.
- [ ] Retention deletes only files the app created, matched by manifest, inside the backup folder.

## Sensitive data
- [ ] Logs contain no customer contact data or payment details.
- [ ] No credentials, tokens or real data in source, tests or configuration.
- [ ] The cloud-folder privacy decision (PC-26) is recorded.
- [ ] If logins exist: salted memory-hard hashes, limited retries, and checks in the main process for each restricted action.

## Dependencies and build
- [ ] The lockfile is committed and production dependencies are minimal.
- [ ] Audit output is recorded, with a decision for each relevant advisory.
- [ ] Electron is a supported release line.
- [ ] Install scripts and native modules are known and expected.
- [ ] Fuses and DevTools settings are verified in the packaged build, not only in source.

## Offline
- [ ] Network disabled: every core function works.
- [ ] Network enabled: no unexpected outgoing requests.
