import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createAccount, signIn } from './helpers.ts';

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

test.describe('accessibilité (axe, WCAG 2.2 AA)', () => {
  test('page de connexion', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });

  test('page de connexion avec une erreur du serveur', async ({ page, request }) => {
    const email = await createAccount(request);
    await page.goto('/login');
    await signIn(page, email, 'not-the-password');
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoViolations(page);
  });

  test("page d'inscription", async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoViolations(page);
  });

  test("page d'inscription avec le résumé d'erreurs", async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoViolations(page);
  });

  test('accueil connecté', async ({ page, request }) => {
    const email = await createAccount(request);
    await page.goto('/login');
    await signIn(page, email);
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    await expectNoViolations(page);
  });

  test('page de connexion à 320 px de large', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, 'no horizontal scrolling at 320 px').toBeLessThanOrEqual(320);
    await expectNoViolations(page);
  });
});
