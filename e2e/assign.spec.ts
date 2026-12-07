import { expect, test } from '@playwright/test';
import { settled, tabTo } from './helpers';

test.describe('supervisor assign', () => {
  test.afterEach(async ({ page }) => {
    await page.evaluate(() => localStorage.removeItem('cmp.demoUserId'));
  });

  test('assigns an unassigned case with the keyboard only; dashboard and announcer update', async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate(() => localStorage.setItem('cmp.demoUserId', 'USR-sup-reyes'));
    await page.goto('/dashboard');
    await settled(page);

    const metric = page.getByRole('link', { name: /Unassigned cases/ }).locator('.value');
    const before = Number(await metric.innerText());
    expect(before).toBeGreaterThan(0);

    const section = page.getByRole('region', { name: 'Unassigned cases' });
    const assign = section.getByRole('button', { name: /^Assign / }).first();
    const label = (await assign.getAttribute('aria-label'))!;
    await tabTo(page, assign);
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Assign case' });
    await expect(dialog).toBeVisible();
    const select = dialog.getByLabel('Assign to');
    await expect(select).toBeFocused();
    await page.keyboard.press('ArrowDown'); // first case manager on the team
    await expect(select).not.toHaveValue('');
    const chosen = (await select.locator('option:checked').innerText()).replace(/ \(.*\)$/, '');

    await tabTo(page, dialog.getByRole('button', { name: 'Assign case' }));
    await page.keyboard.press('Enter');

    await expect(dialog).toBeHidden();
    await expect(page.locator('.cdk-live-announcer-element')).toContainText(`is now assigned to ${chosen}`);
    await expect(metric).toHaveText(String(before - 1));
    await expect(section.getByRole('button', { name: label })).toHaveCount(0);
    // The opener left the list, so focus lands on the section heading, not the page body.
    await expect(page.getByRole('heading', { name: 'Unassigned cases' })).toBeFocused();
  });
});
