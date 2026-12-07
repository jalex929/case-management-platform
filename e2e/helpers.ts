import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** Seeded, deterministic fixtures (frozen clock 2026-12-02, seed 20261202). */
export const FIXTURES = {
  user: 'Dana Alvarez',
  /** Dana's in-progress case with no open tasks: next follow-up starts as "None scheduled". */
  emptyCase: { id: 'CASE-00068', member: 'Nadia Brightworth' },
  /** Dana's case with an overdue and a due-today task, including an open "Call member to confirm appointment". */
  busyCase: { id: 'CASE-00053', member: 'Mateo Hollowdale', openTask: 'Call member to confirm appointment' },
  /** Chris Okafor's case (Community Support): Dana can view it but not change it; Pat Reyes can. */
  otherCase: { id: 'CASE-00010', member: 'Avery Quillridge', owner: 'Chris Okafor' },
  /** A Care Transitions case: outside Pat Reyes's team. */
  otherTeamCase: { id: 'CASE-00003', member: 'Priya Cobblestone' },
  /** The "View as: Member" persona: Dana's in-progress case with a follow-up on Dec 8. */
  member: { id: 'MBR-00071', name: 'Owen Copperdale', firstName: 'Owen' },
} as const;

/** Press Tab until `target` has focus: proves it is reachable by keyboard, in order. */
export async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Could not reach ${target} with the keyboard in ${max} Tab presses`);
}

/** Press an arrow key until `target` has focus (only the active tab is in the Tab order). */
export async function arrowTo(page: Page, target: Locator, key = 'ArrowRight', max = 10) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`Could not reach ${target} with ${key} in ${max} presses`);
}

/** Open a case section (Overview, Tasks, Notes, Activity) using only the keyboard. */
export async function openSection(page: Page, name: string) {
  const sections = page.getByRole('tablist', { name: 'Case sections' });
  const active = sections.getByRole('tab', { selected: true });
  const tab = sections.getByRole('tab', { name });
  const order = (await sections.getByRole('tab').allInnerTexts()).map((t) => t.trim());
  const current = (await active.innerText()).trim();
  await tabTo(page, active);
  await arrowTo(page, tab, order.indexOf(name) >= order.indexOf(current) ? 'ArrowRight' : 'ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Wait until the app has rendered data (no skeletons, no busy tables). */
export async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('ds-skeleton')).toHaveCount(0);
}

/** axe-core scan for WCAG 2.x A/AA rules. Returns violations so the test can print them. */
export async function axe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5),
  }));
}
