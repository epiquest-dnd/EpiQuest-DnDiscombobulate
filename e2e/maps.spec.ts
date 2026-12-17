import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './helpers.ts';

const TINY_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
}

async function signInWithCampaign(page: Page, email: string) {
  await page.goto('/login');
  await signIn(page, email);
  await page.getByRole('link', { name: 'Create a campaign' }).click();
  await page.getByLabel('Name').fill('Phandelver');
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Phandelver' })).toBeVisible();
}

test.describe('cartes', () => {
  test('le MJ crée une carte hexagonale et ouvre l’éditeur', async ({ page, request }) => {
    await signInWithCampaign(page, await createAccount(request));
    await expect(page.getByText('No maps yet')).toBeVisible();

    await page.getByRole('button', { name: 'Create a map' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await page.getByLabel('Name').fill('Cragmaw hideout');
    await page.getByLabel('Width (cells)').fill('0');
    await page.getByRole('button', { name: 'Create map' }).click();
    await expect(page.getByLabel('Width (cells)')).toBeFocused();
    await expect(page.getByText('Enter a whole number between 1 and 200.')).toBeVisible();
    await expectNoViolations(page);

    await page.getByLabel('Width (cells)').fill('12');
    await page.getByLabel('Height (cells)').fill('8');
    await page.getByRole('radio', { name: 'Hex' }).check();
    await page.getByRole('button', { name: 'Create map' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Cragmaw hideout' })).toBeFocused();
    await expect(page.getByText('Hex grid, 12 × 8 hexes')).toBeVisible();
    await expect(page.getByRole('application', { name: 'Map' })).toBeVisible();
    await expect(page.locator('.map-canvas canvas')).toBeVisible();
    await expect(page.getByText('No background image.')).toBeVisible();
    await expectNoViolations(page);

    await page.getByRole('link', { name: 'Back to the campaign' }).click();
    await expect(page.getByRole('link', { name: 'Cragmaw hideout' })).toBeVisible();
  });

  test('le MJ dessine, annule, refait et supprime des éléments', async ({ page, request }) => {
    await signInWithCampaign(page, await createAccount(request));
    await page.getByRole('button', { name: 'Create a map' }).click();
    await page.getByLabel('Name').fill('Crypt');
    await page.getByLabel('Width (cells)').fill('10');
    await page.getByLabel('Height (cells)').fill('10');
    await page.getByRole('button', { name: 'Create map' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Crypt' })).toBeFocused();

    const map = page.getByRole('application', { name: 'Map' });
    const decor = page.getByRole('list', { name: 'Decor' });
    await expect(page.locator('.map-canvas canvas')).toBeVisible();
    const box = (await map.boundingBox())!;
    const at = (x: number, y: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y });

    await map.focus();
    await page.keyboard.press('r');
    await expect(page.getByRole('radio', { name: 'Rectangle' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Decor' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Delete (Del)' })).toBeDisabled();
    const from = at(0.3, 0.3);
    const to = at(0.6, 0.6);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect(decor.getByRole('listitem')).toHaveCount(1);
    await expect(decor.getByRole('listitem')).toContainText('Rectangle');

    await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
    await expect(decor).toBeHidden();
    await map.focus();
    await page.keyboard.press('Control+y');
    await expect(decor.getByRole('listitem')).toHaveCount(1);

    await page.keyboard.press('p');
    for (const [x, y] of [
      [0.55, 0.1],
      [0.68, 0.1],
      [0.62, 0.25],
    ] as const) {
      const point = at(x, y);
      await page.mouse.click(point.x, point.y);
    }
    await page.keyboard.press('Enter');
    await expect(decor.getByRole('listitem')).toHaveCount(2);
    await expect(decor.getByText('Shape with 3 points', { exact: false })).toBeVisible();

    await page.getByRole('radio', { name: 'Select' }).check();
    const inside = at(0.45, 0.45);
    await page.mouse.click(inside.x, inside.y);
    const rectangle = decor.getByRole('listitem').filter({ hasText: 'Rectangle' });
    const before = await rectangle.textContent();
    await page.keyboard.press('ArrowRight');
    await expect(rectangle).not.toHaveText(before ?? '');
    await page.getByRole('button', { name: 'Delete (Del)' }).click();
    await expect(decor.getByRole('listitem')).toHaveCount(1);
    await map.focus();
    await page.keyboard.press('Control+z');
    await expect(decor.getByRole('listitem')).toHaveCount(2);

    await page.reload();
    await expect(page.getByRole('list', { name: 'Decor' }).getByRole('listitem')).toHaveCount(2);
    await expectNoViolations(page);
  });

  test('le MJ importe une image de fond créditée et cale la grille', async ({ page, request }) => {
    await signInWithCampaign(page, await createAccount(request));
    await page.getByRole('button', { name: 'Create a map' }).click();
    await page.getByLabel('Name').fill('Tavern');
    await page.getByRole('button', { name: 'Create map' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Tavern' })).toBeFocused();

    await page.getByLabel('New image').setInputFiles({
      name: 'tavern.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG, 'base64'),
    });
    await page.getByLabel('Credit').fill('Drawn by the EpiQuest team');
    await page.getByRole('button', { name: 'Import' }).click();
    await expect(
      page.getByText('Background image set. Credit: Drawn by the EpiQuest team'),
    ).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Image' })).not.toHaveValue('');

    await page.getByLabel('Number of cells').fill('4');
    await page.getByLabel('Length on the image (px)').fill('280');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Calibrate the grid (currently 70 px per cell)')).toBeVisible();

    await page.getByRole('button', { name: 'Right' }).click();
    await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
    await page.getByRole('button', { name: 'Undo (Ctrl+Z)' }).click();
    await expect(page.getByText('Calibrate the grid (currently 100 px per cell)')).toBeVisible();
    await expectNoViolations(page);
  });
});
