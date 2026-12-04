import { expect, test } from '@playwright/test';
import { axe, FIXTURES, settled } from './helpers';

// The E2E server has no API key, so it never calls the model. The success path is stubbed at
// the network layer; the real server's "not set up" answer is checked as is.

test('the AI summary is asked for, labeled as AI-generated, and not saved', async ({ page }) => {
  const { id } = FIXTURES.busyCase;
  await page.route(`**/api/cases/${id}/summary`, (route) =>
    route.fulfill({
      json: {
        caseId: id,
        summary: 'Rides were arranged for both appointments.\nNext step: confirm Thursday pickup.',
        noteCount: 4,
        generatedAt: '2026-12-02T15:00:00.000Z',
        model: 'claude-opus-5-5',
      },
    }),
  );
  await page.goto(`/cases/${id}/overview`);
  await settled(page);
  const panel = page.getByRole('region', { name: 'AI summary of notes' });
  await panel.getByRole('button', { name: 'Summarize notes' }).click();
  await expect(panel).toContainText('AI-generated. Check it against the notes before acting on it.');
  await expect(panel).toContainText('Next step: confirm Thursday pickup.');
  await expect(panel).toContainText('From 4 submitted notes');
  await expect(panel).toContainText('Not saved to the case');
  await expect(panel.getByRole('button', { name: 'Summarize again' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test('without an API key the panel explains that summaries are not set up', async ({ page }) => {
  await page.goto(`/cases/${FIXTURES.busyCase.id}/overview`);
  await settled(page);
  const panel = page.getByRole('region', { name: 'AI summary of notes' });
  await panel.getByRole('button', { name: 'Summarize notes' }).click();
  await expect(panel.getByRole('alert')).toHaveText(/AI summaries are not set up on this server\./);
});
