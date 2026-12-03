import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { v7 } from 'uuid';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { createTestDb, resetDb } from '../../test/db.ts';

const { db, close } = createTestDb();
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp({ db }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  await close();
});

let gm: string;
let player: string;
let stranger: string;

async function register(displayName: string) {
  const response = await fetch(`${baseUrl}/api/auth/mobile/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `${displayName.toLowerCase()}@example.com`,
      password: 'correct horse',
      displayName,
    }),
  });
  const { token } = (await response.json()) as { token: string };
  return token;
}

function call(method: string, path: string, token?: string, body?: unknown) {
  return fetch(`${baseUrl}/api/campaigns${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function campaignWithPlayer() {
  const campaign = await json(await call('POST', '/', gm, { name: 'The Lost Mine' }));
  const { code } = await json<{ code: string }>(
    await call('POST', `/${campaign.id}/invitation`, gm),
  );
  await call('POST', '/join', player, { code });
  return campaign.id as string;
}

beforeEach(async () => {
  await resetDb(db);
  gm = await register('Gina');
  player = await register('Pablo');
  stranger = await register('Sam');
});

describe('/api/campaigns', () => {
  it('exige une session', async () => {
    const response = await call('GET', '/');
    expect(response.status).toBe(401);
  });

  it('crée une campagne sans exposer les champs internes', async () => {
    const response = await call('POST', '/', gm, {
      name: '  The Lost Mine ',
      description: 'A classic',
    });

    expect(response.status).toBe(201);
    const campaign = await json(response);
    expect(campaign).toMatchObject({
      name: 'The Lost Mine',
      description: 'A classic',
      inviteExpiresAt: null,
    });
    expect(campaign).not.toHaveProperty('nextLogSeq');
    expect(campaign).not.toHaveProperty('inviteCodeHash');

    const list = await json<unknown[]>(await call('GET', '/', gm));
    expect(list).toEqual([{ campaign, role: 'gm' }]);
  });

  it('refuse une campagne sans nom', async () => {
    const response = await call('POST', '/', gm, { name: '  ' });
    expect(response.status).toBe(400);
    expect(await json(response)).toMatchObject({ code: 'campaigns.invalidInput' });
  });

  it('fait rejoindre un joueur par code et lui montre la campagne et ses membres', async () => {
    const campaignId = await campaignWithPlayer();

    expect(await json(await call('GET', `/${campaignId}`, player))).toMatchObject({
      campaign: { id: campaignId },
      role: 'player',
    });
    const members = await json<{ displayName: string; role: string }[]>(
      await call('GET', `/${campaignId}/members`, player),
    );
    expect(members.map((m) => [m.displayName, m.role])).toEqual([
      ['Gina', 'gm'],
      ['Pablo', 'player'],
    ]);
  });

  it('répond 404 à un non-membre, à une campagne inconnue et à un identifiant invalide', async () => {
    const campaignId = await campaignWithPlayer();

    for (const path of [`/${campaignId}`, `/${campaignId}/members`, `/${v7()}`, '/not-a-uuid']) {
      const response = await call('GET', path, stranger);
      expect(response.status).toBe(404);
      expect(await json(response)).toMatchObject({ code: 'campaigns.notFound' });
    }
  });

  it('refuse à un joueur les actions du MJ', async () => {
    const campaignId = await campaignWithPlayer();

    for (const [method, path, body] of [
      ['PATCH', `/${campaignId}`, { name: 'Mine now' }],
      ['POST', `/${campaignId}/invitation`, undefined],
      ['DELETE', `/${campaignId}/invitation`, undefined],
    ] as const) {
      const response = await call(method, path, player, body);
      expect(response.status).toBe(403);
      expect(await json(response)).toMatchObject({ code: 'campaigns.gameMasterOnly' });
    }
  });

  it('laisse le MJ renommer la campagne et fermer les invitations', async () => {
    const campaign = await json(await call('POST', '/', gm, { name: 'Draft' }));
    const { code } = await json<{ code: string }>(
      await call('POST', `/${campaign.id}/invitation`, gm),
    );

    const renamed = await call('PATCH', `/${campaign.id}`, gm, { name: 'The Lost Mine' });
    expect(await json(renamed)).toMatchObject({ name: 'The Lost Mine' });
    expect((await call('PATCH', `/${campaign.id}`, gm, {})).status).toBe(400);

    expect((await call('DELETE', `/${campaign.id}/invitation`, gm)).status).toBe(204);
    const join = await call('POST', '/join', player, { code });
    expect(join.status).toBe(404);
    expect(await json(join)).toMatchObject({ code: 'campaigns.invalidInviteCode' });
  });
});
