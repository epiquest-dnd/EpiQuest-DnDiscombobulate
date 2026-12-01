import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
  expect(summary).toEqual([]);
}

async function openShowcase(page: Page) {
  await page.goto('/design-system');
  await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeFocused();
}

test.describe('design system', () => {
  test("s'ouvre sans être connecté et passe l'audit axe", async ({ page }) => {
    await openShowcase(page);
    await expect(page).toHaveURL('/design-system');
    await expectNoViolations(page);
  });

  test('la modale piège le focus, se ferme avec Échap et rend le focus', async ({ page }) => {
    await openShowcase(page);
    const trigger = page.getByRole('button', { name: 'Start combat' });
    await trigger.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog', { name: 'Start combat?' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expectNoViolations(page);

    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      await expect(dialog.locator(':focus')).toHaveCount(1);
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('la modale confirme une action et annonce le résultat', async ({ page }) => {
    await openShowcase(page);
    await page.getByRole('button', { name: 'Start combat' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();

    await expect(page.getByText('Combat started.')).toHaveAttribute('role', 'status');
    await expect(page.getByRole('button', { name: 'Start combat' })).toBeFocused();
  });

  test('les onglets se parcourent avec les flèches du clavier', async ({ page }) => {
    await openShowcase(page);
    const abilities = page.getByRole('tab', { name: 'Abilities' });
    await expect(abilities).toHaveAttribute('aria-selected', 'true');

    await abilities.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');

    const skills = page.getByRole('tab', { name: 'Skills' });
    await expect(skills).toBeFocused();
    await expect(skills).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).toContainText('Proficient in Performance');
  });

  test('la liste se choisit au clavier et annonce la sélection', async ({ page }) => {
    await openShowcase(page);
    const listbox = page.getByRole('listbox', { name: 'Choose a class' });
    await listbox.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('option', { name: 'Cleric' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('Selected: Cleric')).toBeVisible();
  });

  test('coupe les animations quand le système le demande', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openShowcase(page);
    await page.getByRole('button', { name: 'Start combat' }).click();

    const durations = await page.getByRole('dialog').evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.transitionDuration, style.animationDuration].join(',');
    });
    for (const duration of durations.split(',')) {
      expect(parseFloat(duration)).toBeLessThanOrEqual(0.001);
    }
  });

  test('reste lisible à 200 % de zoom (640 px de large) et à 320 px', async ({ page }) => {
    for (const width of [640, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await openShowcase(page);
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `no horizontal scrolling at ${width} px`).toBeLessThanOrEqual(width);
      await expectNoViolations(page);
    }
  });
});
