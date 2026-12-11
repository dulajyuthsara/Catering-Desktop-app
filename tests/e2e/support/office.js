/**
 * Starts the real program for one test, on its own copy of the invented records:
 *
 *   import { expect, test } from './support/office.js';
 *
 *   test('a payment lowers the balance (F-08)', async ({ office }) => {
 *     const { rows } = await office.call('bookings:list', { view: 'owes' });
 *     await office.go(`/bookings/${rows[0].id}?tab=money`);
 *     await office.page.getByRole('button', { name: 'Record payment' }).first().click();
 *     await office.dialog.getByLabel('Amount received').fill('1500');
 *   });
 *
 * `test.use({ records: 'empty' })` starts with a new folder, as on the first day. A test fails when the window
 * reported an error, even if everything it looked at was right.
 */
import { _electron as electron, test as base } from '@playwright/test';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

export { expect } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const executablePath = createRequire(import.meta.url)('electron');

/** The smallest office screen: 1366x768 without the Windows taskbar. */
const OFFICE_SCREEN = { width: 1366, height: 728 };

async function start(folder, problems) {
  const app = await electron.launch({ executablePath, args: [ROOT, `--data-dir=${folder}`], cwd: ROOT });
  const page = await app.firstWindow();
  page.on('console', (message) => {
    const text = `${message.text()} (${message.location().url})`;
    if (['error', 'warning'].includes(message.type())) problems.push(text);
  });
  page.on('pageerror', (error) => problems.push(error.stack ?? String(error)));
  await page.waitForSelector('#app *');
  return { app, page };
}

async function stop(app) {
  const ended = new Promise((resolve) => { app.process().once('exit', resolve); });
  await app.evaluate(({ app: program }) => program.exit(0)).catch(() => {}); // the window closes before it can answer
  await ended;
}

export const test = base.extend({
  /** 'seeded': one invented year of work. 'empty': the first start. */
  records: ['seeded', { option: true }],

  office: async ({ records }, use, testInfo) => {
    const run = process.env.LAKSHITHA_E2E_FOLDER;
    const folder = mkdtempSync(path.join(run, 'office-'));
    if (records === 'seeded') cpSync(path.join(run, 'template'), folder, { recursive: true });
    const problems = [];
    let { app, page } = await start(folder, problems);

    const office = {
      folder,
      /** Window errors so far. A test that causes one on purpose empties this list. */
      problems,
      get app() { return app; },
      get page() { return page; },
      /** The page next to the menu, without dialogs. */
      get main() { return page.locator('.content'); },
      get dialog() { return page.getByRole('dialog').last(); },
      get toast() { return page.locator('.toast-region'); },

      /** Opens an address such as /bookings/12 and waits until its page is there. */
      async go(address) {
        await page.evaluate((to) => { window.location.hash = to; }, address);
        await page.waitForTimeout(150);
        await page.waitForFunction(() => !document.querySelector('.content .skeleton, .content [aria-busy="true"]'));
      },
      /** Asks the program what is really saved: office.call('bookings:get', { id }). */
      async call(operation, input) {
        const answer = await page.evaluate(([[module, action], value]) => window.api[module][action](value), [operation.split(':'), input]);
        if (!answer.ok) throw new Error(`${operation} was refused: ${JSON.stringify(answer.error)}`);
        return answer.data;
      },
      /** Types into a search box with a list and takes the first answer that contains the text. */
      async pick(label, text, { within = office.main } = {}) {
        const box = within.getByRole('combobox', { name: label, exact: true });
        await box.fill(text);
        await page.getByRole('option').filter({ hasText: new RegExp(text, 'i') }).first().click();
      },
      async resize({ width, height }) {
        await app.evaluate(({ BrowserWindow }, size) => {
          const [window] = BrowserWindow.getAllWindows();
          window.setMinimumSize(300, 300);
          window.unmaximize();
          window.setContentBounds({ x: 0, y: 0, ...size });
        }, { width, height });
        await page.waitForTimeout(300);
      },
      /** The next Windows file windows answer with this path, or with "Cancel" for null. */
      answerFileWindows: (file) => app.evaluate(({ dialog }, answer) => {
        dialog.showSaveDialog = async () => ({ canceled: answer === null, filePath: answer ?? '' });
        dialog.showOpenDialog = async () => ({ canceled: answer === null, filePaths: answer === null ? [] : [answer] });
      }, file),
      /**
       * Text in table cells that does not fit. An amount must never lose digits: also one inside a wider cell,
       * such as a footer total, which a neighbouring cell would paint over.
       */
      cutOffAmounts: () => page.evaluate(() => {
        const AMOUNT = /\d{1,3}(,\d{3})*\.\d{2}/;
        const cells = [...document.querySelectorAll('td.num, dd.num, th')]
          .filter((cell) => cell.offsetParent && cell.scrollWidth > cell.clientWidth + 1).map((cell) => cell.textContent);
        // The text itself is measured: a box can fit its cell while the words inside run out of it.
        const range = document.createRange();
        for (const cell of document.querySelectorAll('td')) {
          if (!cell.offsetParent) continue;
          const box = cell.getBoundingClientRect();
          const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          for (let text = texts.nextNode(); text; text = texts.nextNode()) {
            if (!AMOUNT.test(text.data)) continue;
            range.selectNodeContents(text);
            const { left, right, width } = range.getBoundingClientRect();
            if (width > 0 && (left < box.left - 1 || right > box.right + 1)) cells.push(text.data);
          }
        }
        return cells;
      }),
      /** True when the page itself scrolls sideways. */
      scrollsSideways: () => page.evaluate(() => { const content = document.querySelector('.content'); return content.scrollWidth > content.clientWidth + 1; }),
      /** A picture for a person to look at, in test-results. */
      shot: (name) => page.screenshot({ path: testInfo.outputPath(`${name}.png`) }),
      /**
       * Closes the program and starts it again on the same folder. `before` runs while it is closed and may damage the
       * records; with `begin: false` the test looks at the first screen itself.
       */
      async restart({ before = () => {}, begin = true } = {}) {
        await stop(app);
        await before();
        ({ app, page } = await start(folder, problems));
        await (begin ? office.begin() : office.resize(OFFICE_SCREEN));
      },
      /** Past "Who is working?", as staff do each morning. */
      async begin() {
        await office.resize(OFFICE_SCREEN);
        if (records === 'empty') return;
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.waitForSelector('.sidebar');
      },
    };

    await office.begin();
    await use(office);
    if (testInfo.status !== testInfo.expectedStatus) await office.shot('at-the-end').catch(() => {});
    await stop(app);
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    if (problems.length > 0) throw new Error(`The window reported errors:\n${problems.join('\n')}`);
  },
});
