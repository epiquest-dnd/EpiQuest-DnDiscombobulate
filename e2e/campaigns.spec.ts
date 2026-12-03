import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { PASSWORD, passwordField, signIn, uniqueEmail } from './helpers.ts';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
}

async function accountNamed(request: APIRequestContext, displayName: string) {
  const email = uniqueEmail();
  const response = await request.post('/api/auth/register', {
    data: { email, password: PASSWORD, displayName },
  });
  expect(response.status()).toBe(201);
  return email;
}

async function signedInPage(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await signIn(page, email);
  await expect(page).toHaveURL('/');
  return page;
}

async function createCampaign(page: Page, name: string) {
  await page.getByRole('link', { name: 'Create a campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New campaign' })).toBeFocused();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create campaign' }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function createInvite(page: Page) {
  await page.getByRole('button', { name: 'Create an invite' }).click();
  const code = (await page.locator('.invite__code').textContent()) ?? '';
  expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  return code;
}

test.describe('campagnes', () => {
  test('le MJ crée une campagne, un joueur la rejoint avec le code', async ({
    page,
    browser,
    request,
  }) => {
    const gmEmail = await accountNamed(request, 'Gina');
    const playerEmail = await accountNamed(request, 'Pablo');

    await page.goto('/login');
    await signIn(page, gmEmail);
    await expect(page.getByText(/not in any campaign yet/)).toBeVisible();
    await expectNoViolations(page);

    await createCampaign(page, 'The Lost Mine');
    await expect(page.getByText('Game master').first()).toBeVisible();
    const code = await createInvite(page);
    await expect(page.getByText(`/join/${code}`)).toBeVisible();
    await expectNoViolations(page);

    const player = await signedInPage(browser, playerEmail);
    await player.getByLabel('Invite code').fill(code.toLowerCase().replace('-', ' '));
    await player.getByRole('button', { name: 'Join', exact: true }).click();

    await expect(player.getByRole('heading', { level: 1, name: 'The Lost Mine' })).toBeVisible();
    const members = player.getByRole('region', { name: 'Members' });
    await expect(members.getByRole('listitem')).toHaveCount(2);
    await expect(members).toContainText('Gina');
    await expect(members).toContainText('Pablo');
    await expect(player.getByRole('heading', { name: 'Invite players' })).toHaveCount(0);
    await expect(player.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expectNoViolations(player);

    await player.goto('/');
    await expect(player.getByRole('link', { name: 'The Lost Mine' })).toBeVisible();
  });

  test('un nouveau joueur rejoint par le lien en créant son compte', async ({ page, request }) => {
    const gmEmail = await accountNamed(request, 'Gina');
    await page.goto('/login');
    await signIn(page, gmEmail);
    await createCampaign(page, 'Curse of the Hex');
    const code = await createInvite(page);

    const guest = await (await page.context().browser()!.newContext()).newPage();
    await guest.goto(`/join/${code}`);
    await expect(guest).toHaveURL(/\/login\?redirect=/);
    await guest.getByRole('link', { name: 'Create an account' }).click();
    await expect(guest).toHaveURL(/\/register\?redirect=/);

    await guest.getByLabel('Display name').fill('Nova');
    await guest.getByLabel('Email').fill(uniqueEmail());
    await passwordField(guest).fill(PASSWORD);
    await guest.getByRole('button', { name: 'Create account' }).click();

    await expect(guest.getByRole('heading', { level: 1, name: 'Curse of the Hex' })).toBeVisible();
    await expect(guest.getByRole('region', { name: 'Members' })).toContainText('Nova');
  });

  test('refuse un code fermé et cache la campagne aux autres', async ({
    page,
    browser,
    request,
  }) => {
    const gmEmail = await accountNamed(request, 'Gina');
    const strangerEmail = await accountNamed(request, 'Sam');
    await page.goto('/login');
    await signIn(page, gmEmail);
    await createCampaign(page, 'Secret Vault');
    const campaignUrl = page.url();
    const code = await createInvite(page);
    await page.getByRole('button', { name: 'Stop invitations' }).click();
    await expect(page.getByText('No active invite.')).toBeVisible();

    const stranger = await signedInPage(browser, strangerEmail);
    await stranger.goto(`/join/${code}`);
    await expect(stranger.getByText(/invalid or has expired/)).toBeVisible();
    await expectNoViolations(stranger);

    await stranger.goto(campaignUrl);
    await expect(stranger.getByText(/doesn't exist, or you're not part of it/)).toBeVisible();
    await expect(stranger.getByText('Secret Vault')).toHaveCount(0);
  });

  test('le MJ renomme la campagne et voit les erreurs du formulaire', async ({ page, request }) => {
    const gmEmail = await accountNamed(request, 'Gina');
    await page.goto('/login');
    await signIn(page, gmEmail);

    await page.getByRole('link', { name: 'Create a campaign' }).click();
    await page.getByRole('button', { name: 'Create campaign' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByText('Enter a name.')).toBeVisible();
    await expectNoViolations(page);

    await page.getByLabel('Name').fill('Draft');
    await page.getByRole('button', { name: 'Create campaign' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await page.getByLabel('Name').fill('Tomb of Ash');
    await page.getByLabel('Description').fill('A dungeon crawl.');
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Tomb of Ash' })).toBeVisible();
    await expect(page.getByText('A dungeon crawl.')).toBeVisible();
    await expect(page).toHaveTitle('Tomb of Ash · Discombobulate');
  });
});
