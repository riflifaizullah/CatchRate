import { expect, login, test } from '../_shared/fixture.ts';

test('R1/R2 authentication gate, wrong login error, valid login, and sign out', async ({ page }) => {
  await page.goto('/tickets');
  await expect(page).toHaveURL((u) => u.pathname === '/login');
  await page.goto('/tickets/new');
  await expect(page).toHaveURL((u) => u.pathname === '/login');
  await page.goto('/tickets/TK-101');
  await expect(page).toHaveURL((u) => u.pathname === '/login');

  await page.getByRole('textbox', { name: 'Email', exact: true }).fill('agent@desklite.local');
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveValue('agent@desklite.local');

  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('desk-pass-2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/tickets');

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/login');
  await page.goto('/tickets');
  await expect(page).toHaveURL((u) => u.pathname === '/login');
});

test('R3/R12 seeded tickets, global status counters, page 1 range, and html lang', async ({ page }) => {
  await login(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Open: 4')).toBeVisible();
  await expect(page.getByText('In Progress: 2')).toBeVisible();
  await expect(page.getByText('Resolved: 2')).toBeVisible();
  await expect(page.getByText('Showing 1-5 of 8 tickets')).toBeVisible();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();

  await expect(page.locator('tbody tr')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeEnabled();
});

test('R4 pagination navigation, disabled bounds, clamping, and sort preservation', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByText('Showing 6-8 of 8 tickets')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();

  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();

  await page.goto('/tickets?page=99');
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await page.goto('/tickets?page=0');
  await expect(page.getByText('Page 1 of 2')).toBeVisible();

  await page.getByRole('combobox', { name: 'Sort', exact: true }).selectOption('Title (A-Z)');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/tickets' && u.searchParams.get('sort') === 'title' && u.searchParams.get('page') === '2');
  await expect(page.locator('tbody tr td:nth-child(2)')).toHaveText([
    'Printer jam on floor 2',
    'VPN drops every hour',
    'Wifi slow in meeting room B',
  ]);
});

test('R5 filtering by status, priority, search (ID & title), empty state, and clear filters', async ({ page }) => {
  await login(page);
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('Open');
  await page.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('Urgent');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();

  await expect(page.getByText('Showing 1-2 of 2 tickets')).toBeVisible();
  await expect(page.locator('tbody tr td:nth-child(1)')).toHaveText(['TK-102', 'TK-105']);
  await expect(page.getByText('Open: 4')).toBeVisible();

  await page.getByRole('link', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByText('Showing 1-5 of 8 tickets')).toBeVisible();

  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('tk-108');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('row').filter({ hasText: 'Invoice PDF export timeout' })).toBeVisible();

  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('no-such-ticket');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.getByText('No tickets found')).toBeVisible();
});

test('R6 sorting by newest first, priority highest first, and title A-Z', async ({ page }) => {
  await login(page);
  await expect(page.locator('tbody tr td:nth-child(1)')).toHaveText([
    'TK-101', 'TK-102', 'TK-103', 'TK-104', 'TK-105',
  ]);

  await page.getByRole('combobox', { name: 'Sort', exact: true }).selectOption('Priority (highest first)');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('tbody tr td:nth-child(1)')).toHaveText([
    'TK-102', 'TK-105', 'TK-101', 'TK-108', 'TK-106',
  ]);

  await page.getByRole('combobox', { name: 'Sort', exact: true }).selectOption('Title (A-Z)');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  await expect(page.locator('tbody tr td:nth-child(2)')).toHaveText([
    'Email signature broken',
    'Invoice PDF export timeout',
    'Keyboard replacement',
    'New monitor request',
    'Payroll login locked',
  ]);
});

test('R7 create ticket assigns TK-109, redirects with confirmation, sorts first, and persists', async ({ page }) => {
  await login(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'New ticket', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/tickets/new');

  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Badge reader offline');
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('North entrance scanner does not beep.');
  await page.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('High');
  await page.getByRole('textbox', { name: 'Assignee', exact: true }).fill('Dina');
  await page.getByRole('button', { name: 'Create ticket', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/tickets/TK-109');
  await expect(page.getByRole('status')).toHaveText('Ticket created');
  await expect(page.getByRole('heading', { name: 'TK-109: Badge reader offline' })).toBeVisible();
  await expect(page.getByText('2026-11-25')).toBeVisible();

  await page.getByRole('link', { name: 'Back to tickets', exact: true }).click();
  await expect(page.getByText('Open: 5')).toBeVisible();
  await expect(page.getByText('Showing 1-5 of 9 tickets')).toBeVisible();
  await expect(page.locator('tbody tr').first()).toContainText('TK-109');

  await page.reload();
  await expect(page.locator('tbody tr').first()).toContainText('TK-109');
});

test('R8 create ticket validation messages and input preservation', async ({ page }) => {
  await login(page);
  await page.goto('/tickets/new');
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  const desc = page.getByRole('textbox', { name: 'Description', exact: true });
  const assignee = page.getByRole('textbox', { name: 'Assignee', exact: true });
  const submit = page.getByRole('button', { name: 'Create ticket', exact: true });
  const alert = page.getByRole('alert');

  await submit.click();
  await expect(alert).toHaveText('Title is required');

  await title.fill('Test');
  await desc.fill('Some details');
  await assignee.fill('Amina');
  await submit.click();
  await expect(alert).toHaveText('Title must be at least 5 characters');
  await expect(desc).toHaveValue('Some details');

  await title.fill('X'.repeat(81));
  await submit.click();
  await expect(alert).toHaveText('Title must be 80 characters or fewer');

  await title.fill('Valid ticket title');
  await desc.fill('   ');
  await submit.click();
  await expect(alert).toHaveText('Description is required');
  await expect(title).toHaveValue('Valid ticket title');

  await desc.fill('D'.repeat(501));
  await submit.click();
  await expect(alert).toHaveText('Description must be 500 characters or fewer');

  await desc.fill('Valid description');
  await assignee.fill('');
  await submit.click();
  await expect(alert).toHaveText('Assignee is required');
});

test('R9 edit ticket enforces resolution note when resolving and persists changes', async ({ page }) => {
  await login(page);
  await page.goto('/tickets/TK-101/edit');

  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('Resolved');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Resolution note is required when resolving a ticket');
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveValue('Resolved');

  await page.getByRole('textbox', { name: 'Resolution note', exact: true }).fill('Replaced fuser roller');
  await page.getByRole('combobox', { name: 'Priority', exact: true }).selectOption('Low');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();

  await expect(page).toHaveURL((u) => u.pathname === '/tickets/TK-101');
  await expect(page.getByRole('status')).toHaveText('Ticket updated');
  await expect(page.getByText('Replaced fuser roller')).toBeVisible();

  await page.getByRole('link', { name: 'Back to tickets', exact: true }).click();
  await expect(page.getByText('Open: 3')).toBeVisible();
  await expect(page.getByText('Resolved: 3')).toBeVisible();
});

test('R10/R12 delete ticket confirmation dialog from list and detail page', async ({ page }) => {
  await login(page);
  const row101 = page.getByRole('row').filter({ hasText: 'TK-101' });
  await row101.getByRole('button', { name: 'Delete', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Confirm delete', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row101).toBeVisible();

  await row101.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/tickets');
  await expect(page.getByRole('status')).toHaveText('Ticket deleted');
  await expect(page.getByText('Open: 3')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'TK-101' })).toHaveCount(0);

  await page.goto('/tickets/TK-102');
  await page.getByRole('button', { name: 'Delete ticket', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/tickets');
  await expect(page.getByText('Open: 2')).toBeVisible();
});

test('R11/R12 ticket detail, 404 unknown ticket, and HTML escaping', async ({ page }) => {
  await login(page);
  await page.goto('/tickets/new');
  const rawTitle = '<img src=x onerror=alert(1)> & "Quote"';
  const rawDesc = '<b>Not bold</b> & escaped';
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill(rawTitle);
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill(rawDesc);
  await page.getByRole('textbox', { name: 'Assignee', exact: true }).fill('Amina');
  await page.getByRole('button', { name: 'Create ticket', exact: true }).click();

  await expect(page.getByRole('heading', { name: `TK-109: ${rawTitle}` })).toBeVisible();
  await expect(page.getByText(rawDesc)).toBeVisible();
  await expect(page.locator('main img, main b')).toHaveCount(0);

  const res = await page.goto('/tickets/TK-999');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Ticket not found', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to tickets', exact: true })).toBeVisible();
});
