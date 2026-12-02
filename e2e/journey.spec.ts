import { expect, test } from '@playwright/test';
import { FIXTURES, settled, tabTo } from './helpers';

/**
 * The brief's primary acceptance test, using only the keyboard: dashboard -> queue -> member ->
 * schedule a follow-up -> back to the queue, with the change announced and persisted.
 */
test('case manager schedules a follow-up using only the keyboard', async ({ page }) => {
  const { id, member } = FIXTURES.emptyCase;

  await page.goto('/dashboard');
  await settled(page);
  const upcomingCard = page.getByRole('link', { name: /Upcoming follow-ups/ });
  const upcomingBefore = Number(await upcomingCard.locator('.value').innerText());

  // Skip link is the first stop and moves focus into main content.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();

  // Go to Cases with the keyboard.
  const casesNav = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Cases' });
  await tabTo(page, casesNav);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/cases$/);
  // Route change moves focus to the new page heading.
  await expect(page.getByRole('heading', { level: 1, name: 'Cases' })).toBeFocused();

  // Search for the member.
  const search = page.getByRole('searchbox', { name: 'Search by member name or ID' });
  await tabTo(page, search);
  await page.keyboard.type(member);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`q=${member.replace(' ', '(\\+|%20)')}`));
  await expect(page.getByRole('status').filter({ hasText: 'Showing 1–1 of 1 matching case' })).toBeVisible();
  const row = page.getByRole('row', { name: new RegExp(member) });
  await expect(row.getByRole('cell', { name: 'None scheduled' })).toBeVisible();

  // Open the case from its row.
  const memberLink = row.getByRole('link', { name: member });
  await tabTo(page, memberLink);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/cases/${id}/overview`));
  await expect(page.getByRole('heading', { level: 1, name: member })).toBeFocused();

  // Open the follow-up dialog: focus moves into it.
  const newFollowUp = page.getByRole('button', { name: 'New follow-up' });
  await tabTo(page, newFollowUp);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New follow-up' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Task' })).toBeFocused();

  await page.keyboard.type('Call to confirm Thursday ride');
  // "Tomorrow" is preselected; tab to Save and submit.
  await tabTo(page, dialog.getByRole('button', { name: 'Save follow-up' }));
  await page.keyboard.press('Enter');

  // Dialog closes, success is announced, the task is on the Tasks section.
  await expect(dialog).toBeHidden();
  await expect(page.locator('cdk-live-announcer-element, .cdk-live-announcer-element')).toContainText(
    'Follow-up created: Call to confirm Thursday ride, due 2026-12-03.',
  );
  await expect(page).toHaveURL(new RegExp(`/cases/${id}/tasks`));
  await expect(page.getByRole('heading', { level: 3, name: 'Call to confirm Thursday ride' })).toBeVisible();
  await expect(page.locator('.member-header')).toContainText('Thu, Dec 3, 2026');

  // Refresh: the task is still there (persisted by the API, not held in the browser).
  await page.reload();
  await settled(page);
  await expect(page.getByRole('heading', { level: 3, name: 'Call to confirm Thursday ride' })).toBeVisible();

  // Back to the queue with the keyboard: it reflects the new follow-up date.
  const back = page.getByRole('link', { name: 'Back to cases' });
  await tabTo(page, back);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/cases/);
  await page.getByRole('searchbox', { name: 'Search by member name or ID' }).fill(member);
  const updatedRow = page.getByRole('row', { name: new RegExp(member) });
  await expect(updatedRow).toContainText('Thu, Dec 3, 2026');
  await expect(updatedRow).toContainText('Tomorrow');

  // Dashboard count went up by one.
  await page.goto('/dashboard');
  await settled(page);
  await expect(upcomingCard.locator('.value')).toHaveText(String(upcomingBefore + 1));
});
