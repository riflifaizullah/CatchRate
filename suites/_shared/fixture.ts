import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import { AppConfigSchema, type ActionStep, type AppConfig } from '../../src/dsl.ts';

const DEFAULT_APPS_DIR = path.resolve(import.meta.dirname, '../../apps');
const appConfigCache = new Map<string, AppConfig>();

function loadAppConfig(appId: string): AppConfig {
  const appsDir = process.env.CATCHRATE_APPS_DIR || DEFAULT_APPS_DIR;
  const cacheKey = `${appsDir}::${appId}`;
  const cached = appConfigCache.get(cacheKey);
  if (cached) return cached;
  const cfgPath = path.join(appsDir, appId, 'app.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const parsed = AppConfigSchema.parse(raw);
  appConfigCache.set(cacheKey, parsed);
  return parsed;
}

async function executeActionStep(page: Page, step: ActionStep): Promise<void> {
  switch (step.op) {
    case 'goto':
      await page.goto(step.path);
      return;
    case 'reload':
      await page.reload();
      return;
    case 'click': {
      const root = step.within ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first() : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).click();
      return;
    }
    case 'fill': {
      const root = step.within ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first() : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).fill(step.value);
      return;
    }
    case 'select': {
      const root = step.within ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first() : page;
      await root.getByRole(step.role, { name: step.name, exact: true }).selectOption(step.value);
      return;
    }
    case 'press': {
      if (step.role && step.name) {
        const root = step.within ? page.getByRole(step.within.role).filter({ hasText: step.within.text }).first() : page;
        await root.getByRole(step.role, { name: step.name, exact: true }).press(step.key);
      } else {
        await page.keyboard.press(step.key);
      }
      return;
    }
  }
}

export async function runSetup(page: Page, appId: string, setupName: string): Promise<void> {
  if (setupName === 'none') return;
  const app = loadAppConfig(appId);
  const steps = app.setups[setupName];
  if (!steps) {
    throw new Error(`Unknown setup "${setupName}" for app "${appId}"`);
  }
  for (const step of steps) {
    await executeActionStep(page, step);
  }
}

export async function login(page: Page, appId = 'helpdesk'): Promise<void> {
  await runSetup(page, appId, 'login');
}

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    const allowedOrigin = baseURL ? new URL(baseURL).origin : null;
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        if (!allowedOrigin || new URL(url).origin !== allowedOrigin) {
          await route.abort('blockedbyclient');
          return;
        }
      }
      await route.continue();
    });
    await use(context);
  },
  page: async ({ page }, use, testInfo) => {
    await use(page);
    if (process.env.CATCHRATE_CAPTURE_FAILURE_ARIA === '1' && testInfo.status !== testInfo.expectedStatus) {
      try {
        const snap = (await page.locator('body').ariaSnapshot({ timeout: 2000 })).replaceAll('\r\n', '\n');
        await testInfo.attach('failure-aria-snapshot', {
          body: Buffer.from(snap, 'utf8'),
          contentType: 'text/plain',
        });
      } catch {
        // page may already be closed
      }
    }
  },
});

export { expect };
