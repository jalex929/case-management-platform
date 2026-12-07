import { expect, test } from '@playwright/test';
import { axe, FIXTURES, openSection, settled, tabTo } from './helpers';

const announcer = '.cdk-live-announcer-element';

/**
 * Milestone 2's primary journey, keyboard only (no clicks or fills): open the case from the
 * queue, log a contact-attempt note, hear it announced, see it in the timeline, and refresh.
 */
test('a case manager documents a contact attempt with the keyboard, and it shows everywhere', async ({ page }) => {
  const { id, member } = FIXTURES.emptyCase;
  const subject = 'Voicemail about Thursday ride';
  await page.goto('/cases');
  await settled(page);

  // Open the case from the queue.
  const search = page.getByRole('searchbox', { name: 'Search by member name or ID' });
  await tabTo(page, search);
  await page.keyboard.type(member);
  await page.keyboard.press('Enter');
  const memberLink = page.getByRole('row', { name: new RegExp(member) }).getByRole('link', { name: member });
  await tabTo(page, memberLink);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/cases/${id}/overview`));
  await expect(page.getByRole('heading', { level: 1, name: member })).toBeFocused();
  await settled(page);

  // Notes section via the tab list's arrow keys.
  await openSection(page, 'Notes');
  await expect(page).toHaveURL(new RegExp(`/cases/${id}/notes`));
  await settled(page);

  const newNote = page.getByRole('button', { name: 'New note' });
  await tabTo(page, newNote);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'New note' });
  await expect(dialog).toBeVisible();

  // Type is the first field and has focus; open it and pick "Follow-up attempt" by typing.
  const type = dialog.getByRole('combobox', { name: 'Type' });
  await expect(type).toBeFocused();
  await page.keyboard.press('Space');
  const option = page.getByRole('option', { name: 'Follow-up attempt' });
  await expect(option).toBeVisible();
  await page.keyboard.type('Follow');
  await expect(option).toHaveClass(/mat-mdc-option-active/);
  await page.keyboard.press('Enter');
  await expect(option).toBeHidden();
  await expect(type).toHaveText('Follow-up attempt');

  await tabTo(page, dialog.getByRole('textbox', { name: 'Subject' }));
  await page.keyboard.type(subject);
  await tabTo(page, dialog.getByRole('textbox', { name: 'Note' }));
  await page.keyboard.type('No answer. Left a voicemail asking for a call back.');
  await tabTo(page, dialog.getByRole('button', { name: 'Submit note' }));
  await page.keyboard.press('Enter');

  // Dialog closes, focus returns to the opener, success is announced, the note is listed.
  await expect(dialog).toBeHidden();
  await expect(newNote).toBeFocused();
  await expect(page.locator(announcer)).toContainText(`Note submitted: ${subject}.`);
  const note = page.getByRole('article', { name: subject });
  await expect(note).toContainText('Follow-up attempt');

  // In the activity timeline.
  await openSection(page, 'Activity');
  await settled(page);
  const timelineEntry = page.getByRole('listitem').filter({ hasText: `Note submitted: ${subject}` });
  await expect(timelineEntry).toBeVisible();

  // Refresh: persisted by the API, in the timeline, the notes list and the Overview.
  await page.reload();
  await settled(page);
  await expect(timelineEntry).toBeVisible();
  await openSection(page, 'Notes');
  await settled(page);
  await expect(note).toContainText('Follow-up attempt');
  await openSection(page, 'Overview');
  await settled(page);
  await expect(page.getByRole('region', { name: 'Latest note' })).toContainText(subject);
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
