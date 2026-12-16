/**
 * Google Drive in the real program (Q28, PC-16, ADR 0012): the Gmail box, the browser step, the first copy. Google is
 * replaced outside the program, at its network session and its browser, so nothing in the program knows about the test.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createFakeGoogle } from '../helpers/fake-google.js';
import { expect, test } from './support/office.js';

const EMAIL = 'office.test@gmail.com';

/** Every request of the program to Google is carried to the stand-in in this test. */
async function connectStandIn(office, google) {
  const folder = mkdtempSync(path.join(tmpdir(), 'lakshitha-google-'));
  writeFileSync(path.join(folder, 'google-oauth.json'), JSON.stringify({ installed: { client_id: google.client.id, client_secret: google.client.secret } }));
  const server = createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const { status, headers, body } = google.answer({
      url: decodeURIComponent(request.headers['x-address']), method: request.method, headers: request.headers, body: Buffer.concat(parts),
    });
    response.writeHead(status, headers).end(body);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  await office.app.evaluate(({ app, session, shell }, { to, files }) => {
    app.getAppPath = () => files;
    shell.openExternal = async (url) => { globalThis.openedInBrowser = url; };
    session.fromPartition('google-drive').protocol.handle('https', async (request) => {
      const bytes = ['GET', 'HEAD'].includes(request.method) ? undefined : Buffer.from(await request.arrayBuffer());
      return fetch(to, { method: request.method, body: bytes, headers: {
        'x-address': encodeURIComponent(request.url), 'content-type': request.headers.get('content-type') ?? '', authorization: request.headers.get('authorization') ?? '',
      } });
    });
  }, { to: `http://127.0.0.1:${server.address().port}`, files: folder });
  return {
    opened: () => office.app.evaluate(() => globalThis.openedInBrowser ?? ''),
    stop() { server.close(); rmSync(folder, { recursive: true, force: true }); },
  };
}

test('a copy of the program without the Google file says so, and folders still work', async ({ office }) => {
  await office.app.evaluate(({ app }, folder) => { app.getAppPath = () => folder; }, office.folder);
  await office.go('/settings?tab=backup');
  await expect(office.main).toContainText('not prepared for Google Drive');
  await expect(office.page.getByRole('button', { name: 'Choose folder' })).toBeVisible();
});

test('the Gmail address is typed, Google is asked in the browser, and the first copy is in the Drive', async ({ office }) => {
  const { page } = office;
  const google = createFakeGoogle();
  const standIn = await connectStandIn(office, google);
  try {
    await office.go('/settings?tab=backup');
    await page.getByRole('button', { name: 'Connect Google Drive' }).click();
    await expect(office.main).toContainText('Enter the Gmail address.');
    await page.getByLabel('Gmail address').fill('office.test');
    await page.getByLabel('Gmail address').press('Enter');
    await expect(office.main).toContainText('Enter a full address, such as name@gmail.com');
    await office.shot('drive-empty');

    await page.getByLabel('Gmail address').fill(EMAIL);
    await page.getByRole('button', { name: 'Connect Google Drive' }).click();
    await expect(office.main).toContainText('Google is open in your browser.');
    await office.shot('drive-waiting');
    await expect.poll(standIn.opened).toContain('https://accounts.google.com/');
    expect((await google.visit(await standIn.opened())).text).toContain('Google has answered');

    await expect(office.main).toContainText(`Connected: ${EMAIL}`, { timeout: 30_000 });
    await expect(office.main).toContainText('Last copy in the Drive');
    expect(google.backups()).toHaveLength(1);
    expect(await office.scrollsSideways()).toBe(false);
    await office.shot('drive-connected');

    await page.getByRole('button', { name: 'Back up now' }).click();
    await expect.poll(() => google.backups().length).toBe(2);
    await office.go('/backup');
    await expect(office.main).toContainText(`Saved in the Google Drive of ${EMAIL}`);
    await expect(office.main).not.toContainText('Backups are only on this computer');
    await office.shot('drive-backup-page');

    // The connection is kept on this computer, encrypted by Windows.
    await office.go('/settings?tab=backup');
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await office.dialog.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByLabel('Gmail address')).toBeVisible();
    expect(google.permissions.size).toBe(0);
    expect(google.backups()).toHaveLength(2);
  } finally { standIn.stop(); }
});

test('signing in with another account connects nothing and says which one it was', async ({ office }) => {
  const { page } = office;
  const google = createFakeGoogle({ account: 'somebody.else@gmail.com' });
  const standIn = await connectStandIn(office, google);
  try {
    await office.go('/settings?tab=backup');
    await page.getByLabel('Gmail address').fill(EMAIL);
    await page.getByRole('button', { name: 'Connect Google Drive' }).click();
    await expect.poll(standIn.opened).toContain('https://accounts.google.com/');
    await google.visit(await standIn.opened());
    await expect(office.main).toContainText('You signed in to Google as somebody.else@gmail.com');
    await expect(page.getByLabel('Gmail address')).toHaveValue(EMAIL);
    await office.shot('drive-other-account');
    expect(google.permissions.size).toBe(0);

    await page.getByRole('button', { name: 'Connect Google Drive' }).click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();
  } finally { standIn.stop(); }
});
