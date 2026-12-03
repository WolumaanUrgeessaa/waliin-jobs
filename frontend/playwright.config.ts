import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const webPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 43117);
const baseURL = `http://127.0.0.1:${webPort}`;
const windowsEdge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const executablePath = process.env.E2E_BROWSER_EXECUTABLE
  ?? (process.platform === 'win32' && existsSync(windowsEdge) ? windowsEdge : undefined);

export default defineConfig({
  testDir: './e2e',
  outputDir: '../.work/acceptance/playwright-results',
  fullyParallel: true,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 30_000,
  globalTimeout: 5 * 60_000,
  reporter: 'line',
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node ./node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${webPort}`,
    reuseExistingServer: false,
    timeout: 30_000,
    wait: { stdout: /Ready in/ },
  },
});
