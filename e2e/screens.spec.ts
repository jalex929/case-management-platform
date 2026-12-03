import { expect, test } from '@playwright/test';
import { FIXTURES, settled } from './helpers';

/** Saves reference screenshots to docs/screenshots. Run with `npm run screenshots`. */
const DIR = 'docs/screenshots';
const { busyCase } = FIXTURES;

test.describe('@screens', () => {
  const pages = [
    ['01-dashboard', '/dashboard'],
    ['02-case-queue', '/cases'],
    ['03-case-overview', `/cases/${busyCase.id}/overview`],
    ['04-case-tasks', `/cases/${busyCase.id}/tasks`],
    ['05-case-activity', `/cases/${busyCase.id}/activity`],
    ['06-my-tasks-overdue', '/tasks?view=overdue'],
  ] as const;

  for (const [name, url] of pages) {
    test(name, async ({ page }) => {
      await page.goto(url);
      await settled(page);
      await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
    });
  }

  test('07-follow-up-dialog and 08-errors', async ({ page }) => {
    await page.goto(`/cases/${busyCase.id}/overview`);
    await settled(page);
    await page.getByRole('button', { name: 'New follow-up' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `${DIR}/07-follow-up-dialog.png` });
    await dialog.getByRole('button', { name: 'Save follow-up' }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await page.screenshot({ path: `${DIR}/08-follow-up-errors.png` });
  });

  test('09-view-only-other-case-manager', async ({ page }) => {
    await page.goto(`/cases/${FIXTURES.otherCase.id}/tasks`);
    await settled(page);
    await page.screenshot({ path: `${DIR}/09-view-only.png`, fullPage: true });
  });

  for (const [name, userId, url] of [
    ['10-supervisor-dashboard', 'USR-sup-reyes', '/dashboard'],
    ['11-director-dashboard', 'USR-adm-novak', '/dashboard'],
    ['12-team', 'USR-cm-alvarez', '/team'],
  ] as const) {
    test(name, async ({ page }) => {
      await page.goto('/settings');
      await page.evaluate((id) => localStorage.setItem('cmp.demoUserId', id), userId);
      await page.goto(url);
      await settled(page);
      await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: true });
      await page.evaluate(() => localStorage.removeItem('cmp.demoUserId'));
    });
  }
});
