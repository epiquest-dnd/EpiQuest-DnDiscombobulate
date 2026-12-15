import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './helpers.ts';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map(({ id, nodes }) => ({
    rule: id,
    targets: nodes.map((node) => node.target.join(' ')),
  }));
  expect(summary).toEqual([]);
}

const rollStatus = (page: Page) =>
  page.getByRole('region', { name: 'Dice rolls' }).getByRole('status');

test.describe('fiche de personnage interactive', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = await createAccount(request);
    await page.goto('/login');
    await signIn(page, email);
    await expect(page).toHaveURL('/');
  });

  test('lance une compétence au clavier, résultat tiré et détaillé par le serveur', async ({
    page,
  }) => {
    await page.getByRole('link', { name: 'Pip' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pip' })).toBeFocused();

    const stealth = page.getByRole('button', { name: /Stealth.*Expertise.*\+7/ });
    await stealth.focus();
    await page.keyboard.press('Enter');
    await expect(rollStatus(page)).toContainText(/Stealth\s*\d+\s*d20: \d+ · \+7/);
    await expect(stealth).toBeFocused();

    await page.getByLabel('Normal').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByLabel('Advantage', { exact: true })).toBeChecked();
    await page.getByRole('button', { name: /Dexterity\s*Save/ }).press('Space');
    await expect(rollStatus(page)).toContainText('Dexterity save (Advantage)');
    await expect(rollStatus(page)).toContainText('(dropped)');
    await expect(page.getByText('1 earlier roll')).toBeVisible();
    await expectNoViolations(page);
  });

  test('chaque jet est atteignable au clavier sans être masqué par le bandeau', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/characters/examples/elara');
    const buttons = page.locator('.roll-button');
    await expect(buttons).toHaveCount(33);

    await page.getByLabel('Normal').focus();
    const reached: string[] = [];
    for (let i = 0; i < 33; i++) {
      await page.keyboard.press('Tab');
      const state = await page.evaluate(() => {
        const focused = document.activeElement as HTMLElement;
        const box = focused.getBoundingClientRect();
        const log = document.querySelector('.roll-log')!.getBoundingClientRect();
        return {
          isRoll: focused.classList.contains('roll-button'),
          name: focused.textContent?.replace(/\s+/g, ' ').trim() ?? '',
          visible: box.top >= 0 && box.bottom <= log.top,
        };
      });
      expect(state, `tab ${i + 1}`).toMatchObject({ isRoll: true, visible: true });
      reached.push(state.name);
    }
    expect(new Set(reached).size).toBe(33);
  });

  test('les quatre personnages s’affichent sans violation axe', async ({ page }) => {
    for (const [id, name, ac] of [
      ['bruna', 'Bruna', '18'],
      ['elara', 'Elara', '12'],
      ['pip', 'Pip', '14'],
      ['thorgar', 'Thorgar', '17'],
    ] as const) {
      await page.goto(`/characters/examples/${id}`);
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(
        page.locator('dl > div', { hasText: 'Armor Class' }).getByRole('definition'),
      ).toContainText(ac);
      await expectNoViolations(page);
    }
  });

  test('à 320 px de large : pas de défilement horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/characters/examples/elara');
    await page.getByRole('button', { name: /^Arcana/ }).click();
    await expect(rollStatus(page)).toContainText('Arcana');
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(320);
    await expectNoViolations(page);
  });

  test('serveur injoignable : l’erreur est annoncée et un nouvel essai marche', async ({
    page,
  }) => {
    await page.goto('/characters/examples/bruna');
    await page.route('**/api/rolls', (route) => route.abort());
    await page.getByRole('button', { name: /^Initiative/ }).click();
    await expect(page.getByRole('alert')).toContainText("Can't reach the server");
    await page.unroute('**/api/rolls');
    await page.getByRole('button', { name: /^Initiative/ }).click();
    await expect(rollStatus(page)).toContainText('Initiative');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('personnage d’exemple inconnu', async ({ page }) => {
    await page.goto('/characters/examples/nobody');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Character not found' }),
    ).toBeVisible();
  });
});
