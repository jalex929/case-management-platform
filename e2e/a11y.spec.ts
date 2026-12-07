import { expect, test } from '@playwright/test';
import { axe, FIXTURES, settled } from './helpers';

/**
 * Automated WCAG A/AA checks on every major screen. Passing these is necessary, not sufficient:
 * manual keyboard, screen reader, zoom and contrast checks are recorded in docs/accessibility.md.
 */
const SCREENS = [
  ['dashboard', '/dashboard'],
  ['case queue', '/cases'],
  ['case queue (filtered, all)', '/cases?assignee=all&priority=high'],
  ['member overview', `/cases/${FIXTURES.busyCase.id}/overview`],
  ['member tasks', `/cases/${FIXTURES.busyCase.id}/tasks`],
  ['member notes', `/cases/${FIXTURES.busyCase.id}/notes`],
  ['member activity', `/cases/${FIXTURES.busyCase.id}/activity`],
  ['my tasks', '/tasks?view=overdue'],
  ['team', '/team'],
  ['settings', '/settings'],
] as const;

for (const [name, url] of SCREENS) {
  test(`no axe violations: ${name}`, async ({ page }) => {
    await page.goto(url);
    await settled(page);
    expect(await axe(page)).toEqual([]);
  });
}

for (const [role, userId, home] of [
  ['supervisor', 'USR-sup-reyes', '/dashboard'],
  ['director', 'USR-adm-novak', '/dashboard'],
  ['member', FIXTURES.member.id, '/my-case'],
] as const) {
  test(`no axe violations: ${role} home page`, async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate((id) => localStorage.setItem('cmp.demoUserId', id), userId);
    await page.goto(home);
    await settled(page);
    expect(await axe(page)).toEqual([]);
    await page.evaluate(() => localStorage.removeItem('cmp.demoUserId'));
  });
}

test('no axe violations: follow-up dialog with validation errors', async ({ page }) => {
  await page.goto(`/cases/${FIXTURES.busyCase.id}/overview`);
  await settled(page);
  await page.getByRole('button', { name: 'New follow-up' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save follow-up' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test('every page has exactly one h1 and a main landmark', async ({ page }) => {
  for (const [, url] of SCREENS) {
    await page.goto(url);
    await settled(page);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveCount(1);
  }
});
