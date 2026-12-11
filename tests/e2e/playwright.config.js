/** End-to-end tests: the real program, on invented records in a folder of their own. Run with `npm run test:e2e`. */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  globalSetup: './support/seed.js',
  outputDir: '../../test-results',
  timeout: 90_000,
  expect: { timeout: 7_000 },
  // Each test starts its own program. More at once makes slow computers look like broken tests.
  workers: 2,
  fullyParallel: true,
  retries: 0, // a test that passes the second time found something
  forbidOnly: true,
  reporter: [['list']],
});
