// The learning engines from first check to remembered skill, on this computer
// only. The main suite next door tests the deployed app; this one needs no
// account, no secret and no network.
import { defineConfig, devices } from '@playwright/test';
import people from './people.cjs';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  workers: 1, // one learner's story, in order
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  outputDir: '../test-results/learning-engines',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${people.ports.web}`,
    timezoneId: 'Asia/Kolkata',
    serviceWorkers: 'block',
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    // CHROME_PATH: use a Chrome that is already installed.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: { command: 'node server.cjs', cwd: import.meta.dirname, url: `http://localhost:${people.ports.web}`, timeout: 60_000 },
});
