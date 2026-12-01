import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const PASSWORD = 'dragonfire-42';
export const DISPLAY_NAME = 'Mira';

export function uniqueEmail(): string {
  return `player-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function createAccount(request: APIRequestContext): Promise<string> {
  const email = uniqueEmail();
  const response = await request.post('/api/auth/register', {
    data: { email, password: PASSWORD, displayName: DISPLAY_NAME },
  });
  expect(response.status(), 'account created through the API').toBe(201);
  return email;
}

export function passwordField(page: Page) {
  return page.getByLabel('Password', { exact: true });
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email);
  await passwordField(page).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
