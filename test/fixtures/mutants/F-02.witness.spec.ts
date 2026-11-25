import { expect } from '@playwright/test';
import { test } from '../../../suites/_shared/fixture.ts';

test('W-F02 clicking Add one increments count', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add one', exact: true }).click();
  await expect(page.getByText('Count: 1')).toBeVisible();
});
