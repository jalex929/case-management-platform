import { expect, test } from '@playwright/test';
import { axe, FIXTURES, settled, tabTo } from './helpers';

const announcer = '.cdk-live-announcer-element';

test('a case manager documents a contact attempt with the keyboard, and it shows everywhere', async ({ page }) => {
  const { id } = FIXTURES.emptyCase;
  await page.goto(`/cases/${id}/notes`);
  await settled(page);

  const newNote = page.getByRole('button', { name: 'New note' });
  await tabTo(page, newNote);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New note' });
  await expect(dialog).toBeVisible();

  await dialog.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Follow-up attempt' }).click();
  await dialog.getByRole('textbox', { name: 'Subject' }).fill('Voicemail about Thursday ride');
  await dialog.getByRole('textbox', { name: 'Note' }).fill('No answer. Left a voicemail asking for a call back.');
  await tabTo(page, dialog.getByRole('button', { name: 'Submit note' }));
  await page.keyboard.press('Enter');

  await expect(dialog).toBeHidden();
  await expect(page.locator(announcer)).toContainText('Note submitted: Voicemail about Thursday ride.');
  const note = page.getByRole('article', { name: 'Voicemail about Thursday ride' });
  await expect(note).toContainText('Follow-up attempt');

  // Persisted, on the Overview, and in the timeline.
  await page.reload();
  await settled(page);
  await expect(note).toBeVisible();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByRole('region', { name: 'Latest note' })).toContainText('Voicemail about Thursday ride');
  await page.getByRole('tab', { name: 'Activity' }).click();
  await expect(page.getByText('Note submitted: Voicemail about Thursday ride')).toBeVisible();
});

test('a draft can be finished later; a submitted note is corrected with an amendment', async ({ page }) => {
  const { id } = FIXTURES.emptyCase;
  await page.goto(`/cases/${id}/notes`);
  await settled(page);

  await page.getByRole('button', { name: 'New note' }).click();
  let dialog = page.getByRole('dialog', { name: 'New note' });
  await dialog.getByRole('textbox', { name: 'Subject' }).fill('Ride schedule');
  await dialog.getByRole('textbox', { name: 'Note' }).fill('Ride booked for 9 AM.');
  await dialog.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator(announcer)).toContainText('Draft saved: Ride schedule.');
  const draft = page.getByRole('article', { name: 'Ride schedule' });
  await expect(draft).toContainText('Draft, only you can see it');

  await draft.getByRole('button', { name: /Finish draft/ }).click();
  dialog = page.getByRole('dialog', { name: 'Edit draft note' });
  await expect(dialog.getByRole('textbox', { name: 'Note' })).toHaveValue('Ride booked for 9 AM.');
  await dialog.getByRole('button', { name: 'Submit note' }).click();
  await expect(draft).not.toContainText('Draft, only you can see it');

  await draft.getByRole('button', { name: /Add amendment/ }).click();
  dialog = page.getByRole('dialog', { name: 'Add an amendment' });
  await dialog.getByRole('button', { name: 'Add amendment' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Amendment: Enter the amendment.');
  await dialog.getByRole('textbox', { name: 'Amendment' }).fill('Correction: the ride is at 9:30 AM.');
  await dialog.getByRole('button', { name: 'Add amendment' }).click();
  await expect(draft).toContainText('Ride booked for 9 AM.'); // the original never changes
  await expect(draft).toContainText('Correction: the ride is at 9:30 AM.');
});

test('an on-hold case says why, in the header and in its notes', async ({ page }) => {
  const res = await page.request.get('/api/cases?status=on_hold&pageSize=1', {
    headers: { 'x-demo-user': 'USR-adm-novak' },
  });
  const caseId = (await res.json()).items[0].caseId as string;
  await page.goto(`/cases/${caseId}/overview`);
  await settled(page);
  await expect(page.locator('.hold-reason')).toContainText(/On hold: \w+/);
  await page.getByRole('tab', { name: 'Notes' }).click();
  await expect(page.getByRole('article', { name: 'Case placed on hold' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test("someone else's case shows notes but no way to write them", async ({ page }) => {
  await page.goto(`/cases/${FIXTURES.otherCase.id}/notes`);
  await settled(page);
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'New note' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Add amendment/ })).toHaveCount(0);
});
