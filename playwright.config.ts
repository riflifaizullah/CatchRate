import os from 'node:os';
import { defineConfig } from '@playwright/test';

const workers = Math.max(1, Math.min(4, os.cpus().length));

export default defineConfig({
  testDir: '.',
  testMatch: ['**/*.spec.ts'],
  testIgnore: ['**/node_modules/**'],
  outputDir: process.env.CATCHRATE_OUTPUT_DIR || 'test-results',
  timeout: 15_000,
  expect: {
    timeout: 3_000,
  },
  retries: 0,
  workers,
  fullyParallel: true,
  reporter: [['line']],
  use: {
    browserName: 'chromium',
    headless: true,
    baseURL: process.env.CATCHRATE_BASE_URL || 'http://127.0.0.1:3000',
    actionTimeout: 3_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
