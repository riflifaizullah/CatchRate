import { expect, test } from '../../suites/_shared/fixture.ts';

test('F1 initial price is 10', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Price: 10')).toBeVisible();
});

test('F2 Add one increments count', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add one', exact: true }).click();
  await expect(page.getByText('Count: 1')).toBeVisible();
});
