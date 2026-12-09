import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './helpers.ts';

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
});
