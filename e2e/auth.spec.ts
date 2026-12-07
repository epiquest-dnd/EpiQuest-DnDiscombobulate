import { expect, test } from '@playwright/test';
import {
  createAccount,
  DISPLAY_NAME,
  passwordField,
  PASSWORD,
  signIn,
  uniqueEmail,
} from './helpers.ts';

test.describe('connexion', () => {
  test('envoie un visiteur non connecté sur la connexion, titre annoncé', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveURL(/\/login\?redirect=/);
    await expect(page).toHaveTitle('Sign in · Discombobulate');
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in to roll' })).toBeFocused();
  });

  test('affiche le nom du produit et la mention non officielle', async ({ page }) => {
    await page.goto('/login');

    await expect(page.getByText('DnDiscombobulate', { exact: true })).toBeVisible();
    await expect(page.getByText('Do Not Discombobulate', { exact: true })).toBeAttached();
    await expect(page.getByRole('contentinfo')).toHaveText(
      'Unofficial project, not approved or sponsored by Wizards of the Coast.',
    );
  });

  test('connecte un compte et revient sur la page demandée', async ({ page, request }) => {
    const email = await createAccount(request);

    await page.goto('/');
    await signIn(page, email);

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Welcome, ${DISPLAY_NAME}`);
  });

  test('envoie le formulaire avec la touche Entrée', async ({ page, request }) => {
    const email = await createAccount(request);

    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await passwordField(page).fill(PASSWORD);
    await passwordField(page).press('Enter');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Welcome, ${DISPLAY_NAME}`);
  });

  test("refuse un mauvais mot de passe sans effacer l'email", async ({ page, request }) => {
    const email = await createAccount(request);

    await page.goto('/login');
    await signIn(page, email, 'not-the-password');

    await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
    await expect(page.getByLabel('Email')).toHaveValue(email);
    await expect(page).toHaveURL('/login');
  });

  test('signale les champs vides et place le focus sur le premier', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByLabel('Email')).toBeFocused();
    await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter your email.');
    await expect(passwordField(page)).toHaveAccessibleDescription('Enter your password.');
  });

  test('affiche le mot de passe avec un bouton accessible au clavier', async ({ page }) => {
    await page.goto('/login');
    await passwordField(page).fill(PASSWORD);

    const toggle = page.getByRole('button', { name: 'Show password' });
    await passwordField(page).press('Tab');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(passwordField(page)).toHaveAttribute('type', 'text');
  });

  test('ignore une redirection vers un autre site', async ({ page, request }) => {
    const email = await createAccount(request);

    await page.goto('/login?redirect=//example.org/phishing');
    await signIn(page, email);

    await expect(page).toHaveURL('/');
  });
});

test.describe('inscription', () => {
  test("crée un compte, ouvre l'accueil puis se déconnecte", async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Display name').fill(DISPLAY_NAME);
    await page.getByLabel('Email').fill(uniqueEmail());
    await passwordField(page).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Welcome, ${DISPLAY_NAME}`);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL('/login');

    await page.goto('/');
    await expect(page).toHaveURL(/\/login\?redirect=/);
  });

  test('résume les erreurs, prend le focus et mène à chaque champ', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();

    const summary = page.getByRole('alert').filter({ hasText: 'problems to fix' });
    await expect(summary).toBeFocused();
    await expect(summary.getByRole('heading')).toHaveText('3 problems to fix');
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');

    await summary.getByRole('link', { name: 'Enter your email.' }).click();
    await expect(page.getByLabel('Email')).toBeFocused();
  });

  test("indique la longueur minimale avant d'envoyer", async ({ page }) => {
    await page.goto('/register');

    await expect(passwordField(page)).toHaveAccessibleDescription('At least 8 characters.');

    await page.getByLabel('Display name').fill(DISPLAY_NAME);
    await page.getByLabel('Email').fill(uniqueEmail());
    await passwordField(page).fill('d20');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(passwordField(page)).toHaveAccessibleDescription(
      'At least 8 characters. Use at least 8 characters.',
    );
  });

  test('signale un email déjà utilisé sur le champ email', async ({ page, request }) => {
    const email = await createAccount(request);

    await page.goto('/register');
    await page.getByLabel('Display name').fill(DISPLAY_NAME);
    await page.getByLabel('Email').fill(email);
    await passwordField(page).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByLabel('Email')).toHaveAccessibleDescription(
      'An account already uses this email.',
    );
    await expect(page).toHaveURL('/register');
  });
});
