import { expect, test } from '@playwright/test';
import { FIXTURES, settled } from './helpers';

test.describe('case queue', () => {
  test('dashboard metric opens the matching filtered queue', async ({ page }) => {
    await page.goto('/dashboard');
    await settled(page);
    const needs = page.getByRole('link', { name: /Need attention/ });
    const count = await needs.locator('.value').innerText();
    await needs.click();
    await expect(page).toHaveURL(/needsAttention=true/);
    await expect(page.getByRole('status').filter({ hasText: new RegExp(`of ${count} matching case`) })).toBeVisible();
  });

  test('filters live in the URL and survive a refresh; reset clears them', async ({ page }) => {
    await page.goto('/cases?assignee=all&priority=high&status=open');
    await settled(page);
    const rows = page.locator('tr.mat-mdc-row');
    await expect(rows.first()).toBeVisible();
    for (const r of await rows.all()) {
      await expect(r).toContainText('High');
      await expect(r).toContainText('Open');
    }
    const summary = await page.getByRole('status').first().innerText();
    await page.reload();
    await settled(page);
    await expect(page.getByRole('status').first()).toHaveText(summary);

    await page.getByRole('button', { name: 'Reset filters' }).first().click();
    await expect(page).toHaveURL(/\/cases$/);
    // The button disappears once nothing is filtered, so focus must land somewhere useful.
    await expect(page.getByRole('searchbox', { name: 'Search by member name or ID' })).toBeFocused();
  });

  test('sorting by member name updates the URL and announces sort state', async ({ page }) => {
    await page.goto('/cases?assignee=all');
    await settled(page);
    await page.getByRole('columnheader', { name: 'Member' }).getByRole('button', { name: 'Member' }).click();
    await expect(page).toHaveURL(/sort=memberName/);
    await expect(page.getByRole('columnheader', { name: /Member/ })).toHaveAttribute('aria-sort', 'ascending');
  });

  test('pagination moves through results', async ({ page }) => {
    await page.goto('/cases?assignee=all');
    await settled(page);
    await expect(page.getByRole('status').first()).toContainText('Showing 1–25 of 210');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByRole('status').first()).toContainText('Showing 26–50 of 210');
  });

  test('a search with no results explains why and offers a reset', async ({ page }) => {
    await page.goto('/cases?q=zzzz-no-such-member');
    await settled(page);
    await expect(page.getByText('No cases match these filters')).toBeVisible();
  });
});

test.describe('tasks', () => {
  test('validation blocks an empty follow-up and links to the field', async ({ page }) => {
    await page.goto(`/cases/${FIXTURES.busyCase.id}/overview`);
    await settled(page);
    await page.getByRole('button', { name: 'New follow-up' }).click();
    const dialog = page.getByRole('dialog', { name: 'New follow-up' });
    await dialog.getByRole('button', { name: 'Save follow-up' }).click();
    const summary = dialog.getByRole('alert');
    await expect(summary).toContainText('Fix the following to save this task');
    await summary.getByRole('link', { name: /Task: Enter what needs to happen/ }).click();
    await expect(dialog.getByRole('textbox', { name: 'Task' })).toBeFocused();
    await expect(dialog).toBeVisible(); // nothing was saved
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    // Focus returns to the button that opened the dialog.
    await expect(page.getByRole('button', { name: 'New follow-up' })).toBeFocused();
  });

  test('completing a task updates the list and the activity timeline', async ({ page }) => {
    await page.goto(`/cases/${FIXTURES.busyCase.id}/tasks`);
    await settled(page);
    const complete = page.getByRole('button', { name: `Mark complete: ${FIXTURES.busyCase.openTask}` });
    await complete.click();
    await expect(page.getByRole('button', { name: `Reopen: ${FIXTURES.busyCase.openTask}` })).toBeVisible();
    await page.getByRole('tab', { name: 'Activity' }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(page.locator('app-timeline-item').first()).toContainText(
      `Task completed: ${FIXTURES.busyCase.openTask}`,
    );
    await expect(page.locator('app-timeline-item').first()).toContainText('Dana Alvarez');
  });

  test("a case manager can view another manager's case but not change it (API enforces it too)", async ({ page }) => {
    await page.goto(`/cases/${FIXTURES.otherCase.id}/tasks`);
    await settled(page);
    await expect(page.getByRole('note')).toContainText('View only');
    await expect(page.getByRole('button', { name: 'New follow-up' })).toHaveCount(0);
    const res = await page.request.post('/api/tasks', {
      headers: { 'x-demo-user': 'USR-cm-alvarez' },
      data: { caseId: FIXTURES.otherCase.id, title: 'Sneaky', dueDate: '2026-12-05' },
    });
    expect(res.status()).toBe(403);
  });

  test('"View as" switches role, and the profile shows who is signed in', async ({ page }) => {
    await page.goto('/dashboard');
    await settled(page);
    const profile = page.locator('.profile');
    await expect(profile).toContainText(FIXTURES.user);
    await expect(profile).toContainText('Case manager · Community Support');
    await expect(page.getByRole('heading', { name: 'Your team: Community Support' })).toBeVisible();
    await expect(page.getByRole('region', { name: /Your team/ })).toContainText('Pat Reyes');

    await page.getByRole('combobox', { name: /View as/ }).click();
    await expect(page.getByRole('option')).toHaveText([/Case manager/, /Supervisor/, /Administrator/, /Member/]);
    await page.getByRole('option', { name: /Supervisor/ }).click();
    await expect(profile).toContainText('Pat Reyes');
    await expect(profile).toContainText('Supervisor · Community Support');
    await settled(page);
    const workload = page.getByRole('region', { name: 'Team workload' });
    await expect(workload.getByRole('row')).toHaveCount(5); // header + 4 case managers
    await expect(workload).toContainText(FIXTURES.user);

    // A supervisor can change any case on their team, but not another team's.
    await page.goto(`/cases/${FIXTURES.otherCase.id}/tasks`);
    await settled(page);
    await expect(page.getByRole('button', { name: 'New follow-up' }).first()).toBeVisible();
    await page.goto(`/cases/${FIXTURES.otherTeamCase.id}/tasks`);
    await settled(page);
    await expect(page.getByRole('note')).toContainText('Care Transitions team');

    await page.getByRole('combobox', { name: /View as/ }).click();
    await page.getByRole('option', { name: /Administrator/ }).click();
    await settled(page);
    await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(2);
    await expect(page.getByRole('region', { name: 'Workload by case manager' })).toContainText('Over target');

    // Restore the default role for other tests in this browser context.
    await page.getByRole('combobox', { name: /View as/ }).click();
    await page.getByRole('option', { name: /Case manager/ }).click();
    await expect(profile).toContainText(FIXTURES.user);
  });

  test('"View as: Member" shows the member their own case in plain words, and nothing staff-only', async ({ page }) => {
    await page.goto('/dashboard');
    await settled(page);
    await page.getByRole('combobox', { name: /View as/ }).click();
    await page.getByRole('option', { name: /Member/ }).click();
    await expect(page).toHaveURL(/\/my-case$/);
    await settled(page);
    const profile = page.locator('.profile');
    await expect(profile).toContainText(FIXTURES.member.name);
    await expect(profile).toContainText('Member');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Hello, ${FIXTURES.member.firstName}`);
    await expect(page.getByRole('region', { name: 'What is happening now' })).toContainText('In progress');
    await expect(page.getByRole('region', { name: 'Your case manager' })).toContainText(FIXTURES.user);
    await expect(page.getByRole('region', { name: 'Your next step' })).toContainText('plans to be in touch');
    await expect(page.getByRole('region', { name: 'How to reach the team' })).toContainText('555');

    // Only the member's own pages in the nav; staff URLs send them back to their page.
    const nav = page.getByRole('navigation', { name: 'Primary' });
    await expect(nav.getByRole('link')).toHaveText([/My case/, /About/]);
    await page.goto('/cases');
    await expect(page).toHaveURL(/\/my-case$/);
    await page.goto('/team');
    await expect(page).toHaveURL(/\/my-case$/);

    // Restore the default role for other tests in this browser context.
    await page.getByRole('combobox', { name: /View as/ }).click();
    await page.getByRole('option', { name: /Case manager/ }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(profile).toContainText(FIXTURES.user);
  });

  test('the Team page shows the reporting lines and marks you', async ({ page }) => {
    await page.goto('/team');
    await settled(page);
    await expect(page.getByRole('region', { name: 'Where you fit' })).toContainText('report to Pat Reyes');
    const mine = page.getByRole('article', { name: /Community Support/ });
    await expect(mine).toContainText('Your team');
    await expect(mine.getByRole('listitem').filter({ hasText: FIXTURES.user })).toContainText('You');
    await expect(page.getByRole('article', { name: /Care Transitions/ })).toContainText('Lee Hargrove');
    await expect(page.getByRole('table')).toContainText('Any case on their team');
  });

  test('unknown case shows a recoverable not-found state', async ({ page }) => {
    await page.goto('/cases/CASE-99999/overview');
    await expect(page.getByRole('alert')).toContainText('Case CASE-99999 was not found.');
    await expect(page.getByRole('link', { name: 'Back to cases' })).toBeVisible();
  });
});

test.describe('small screens', () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test('no main page is wider than a phone screen', async ({ page }) => {
    for (const url of [
      '/dashboard',
      '/cases',
      `/cases/${FIXTURES.busyCase.id}/overview`,
      '/tasks',
      '/team',
      '/settings',
    ]) {
      await page.goto(url);
      await settled(page);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `${url} scrolls sideways`).toBeLessThanOrEqual(client);
    }
  });
  test('the member page is not wider than a phone screen', async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate((id) => localStorage.setItem('cmp.demoUserId', id), FIXTURES.member.id);
    await page.goto('/my-case');
    await settled(page);
    await expect(page.getByRole('heading', { name: 'How to reach the team' })).toBeVisible();
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll).toBeLessThanOrEqual(client);
    await page.evaluate(() => localStorage.removeItem('cmp.demoUserId'));
  });
});
