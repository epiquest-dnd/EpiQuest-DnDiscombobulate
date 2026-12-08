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
let campaignId: string;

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

const NEW_MAP = { name: 'Crypt', gridType: 'square', widthCells: 30, heightCells: 20, cellPx: 100 };
const RECT = { kind: 'rect', x: 2, y: 3, width: 1, height: 1 };

async function createMap() {
  const response = await call('POST', `/${campaignId}/maps`, gm, NEW_MAP);
  expect(response.status).toBe(201);
  return json<{ id: string }>(response);
}

async function addObject(mapId: string, layer: string, label: string) {
  const response = await call('POST', `/${campaignId}/maps/${mapId}/objects`, gm, {
    layer,
    shape: RECT,
    label,
  });
  expect(response.status).toBe(201);
  return json<{ id: string }>(response);
}

beforeEach(async () => {
  await resetDb(db);
  gm = await register('Gina');
  player = await register('Pablo');
  stranger = await register('Sam');
  const campaign = await json(await call('POST', '/', gm, { name: 'The Lost Mine' }));
  campaignId = campaign.id as string;
  const { code } = await json<{ code: string }>(
    await call('POST', `/${campaignId}/invitation`, gm),
  );
  await call('POST', '/join', player, { code });
});

describe('/api/campaigns/:campaignId/maps', () => {
  it('crée une carte inactive avec ses quatre calques', async () => {
    const map = await json(await call('POST', `/${campaignId}/maps`, gm, NEW_MAP));

    expect(map).toMatchObject({ ...NEW_MAP, campaignId, cellFt: 5, active: false });
    const detail = await json<{ layers: { kind: string }[]; objects: unknown[] }>(
      await call('GET', `/${campaignId}/maps/${map.id}`, gm),
    );
    expect(detail.layers.map((layer) => layer.kind)).toEqual([
      'background',
      'decor',
      'tokens',
      'gm',
    ]);
    expect(detail.objects).toEqual([]);
  });

  it('ne montre au joueur que les cartes actives, sans le calque MJ', async () => {
    const map = await createMap();
    await createMap();
    await addObject(map.id, 'decor', 'Altar');
    await addObject(map.id, 'gm', 'Hidden trap');

    expect(await json<unknown[]>(await call('GET', `/${campaignId}/maps`, player))).toEqual([]);
    expect((await call('GET', `/${campaignId}/maps/${map.id}`, player)).status).toBe(404);

    expect((await call('PUT', `/${campaignId}/maps/${map.id}/active`, gm)).status).toBe(204);

    const list = await json<{ id: string }[]>(await call('GET', `/${campaignId}/maps`, player));
    expect(list.map(({ id }) => id)).toEqual([map.id]);
    const detail = await json<{ layers: { kind: string }[]; objects: { label: string }[] }>(
      await call('GET', `/${campaignId}/maps/${map.id}`, player),
    );
    expect(detail.layers.map((layer) => layer.kind)).not.toContain('gm');
    expect(detail.objects.map((object) => object.label)).toEqual(['Altar']);
    expect(JSON.stringify(detail)).not.toContain('Hidden trap');

    const gmDetail = await json<{ objects: unknown[] }>(
      await call('GET', `/${campaignId}/maps/${map.id}`, gm),
    );
    expect(gmDetail.objects).toHaveLength(2);

    expect((await call('DELETE', `/${campaignId}/maps/${map.id}/active`, gm)).status).toBe(204);
    expect((await call('GET', `/${campaignId}/maps/${map.id}`, player)).status).toBe(404);
  });

  it('réserve les modifications au MJ et cache tout aux non-membres', async () => {
    const map = await createMap();
    const object = await addObject(map.id, 'decor', 'Altar');

    for (const [method, path, body] of [
      ['POST', '/maps', NEW_MAP],
      ['PATCH', `/maps/${map.id}`, { name: 'Mine' }],
      ['PUT', `/maps/${map.id}/active`, undefined],
      ['POST', `/maps/${map.id}/objects`, { layer: 'decor', shape: RECT }],
      ['PATCH', `/maps/${map.id}/objects/${object.id}`, { label: 'Mine' }],
      ['DELETE', `/maps/${map.id}/objects/${object.id}`, undefined],
    ] as const) {
      const asPlayer = await call(method, `/${campaignId}${path}`, player, body);
      expect([method, path, asPlayer.status]).toEqual([method, path, 403]);
      expect(await json(asPlayer)).toMatchObject({ code: 'campaigns.gameMasterOnly' });

      const asStranger = await call(method, `/${campaignId}${path}`, stranger, body);
      expect([method, path, asStranger.status]).toEqual([method, path, 404]);
      expect(await json(asStranger)).toMatchObject({ code: 'campaigns.notFound' });
    }
    expect((await call('GET', `/${campaignId}/maps`, stranger)).status).toBe(404);
    expect((await call('GET', `/${campaignId}/maps`)).status).toBe(401);
  });

  it('modifie, déplace de calque et supprime un objet', async () => {
    const map = await createMap();
    const object = await addObject(map.id, 'decor', 'Altar');
    const path = `/${campaignId}/maps/${map.id}/objects/${object.id}`;

    const moved = await call('PATCH', path, gm, {
      layer: 'gm',
      shape: {
        kind: 'polygon',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      },
    });
    expect(moved.status).toBe(200);
    expect(await json(moved)).toMatchObject({ id: object.id, layer: 'gm', label: 'Altar' });

    expect((await call('DELETE', path, gm)).status).toBe(204);
    expect(await json(await call('DELETE', path, gm))).toMatchObject({
      code: 'maps.objectNotFound',
    });
  });

  it("ne touche pas aux objets d'une autre carte ni d'une autre campagne", async () => {
    const map = await createMap();
    const other = await createMap();
    const object = await addObject(map.id, 'decor', 'Altar');

    const wrongMap = await call(
      'DELETE',
      `/${campaignId}/maps/${other.id}/objects/${object.id}`,
      gm,
    );
    expect(await json(wrongMap)).toMatchObject({ code: 'maps.objectNotFound' });

    const elsewhere = await json(await call('POST', '/', gm, { name: 'Other campaign' }));
    const crossCampaign = await call('GET', `/${elsewhere.id}/maps/${map.id}`, gm);
    expect(crossCampaign.status).toBe(404);
    expect(await json(crossCampaign)).toMatchObject({ code: 'maps.notFound' });

    expect(await json(await call('GET', `/${campaignId}/maps/${v7()}`, gm))).toMatchObject({
      code: 'maps.notFound',
    });
    expect(await json(await call('GET', `/${campaignId}/maps/not-a-uuid`, gm))).toMatchObject({
      code: 'maps.notFound',
    });
  });

  it('valide les entrées', async () => {
    const tooBig = await call('POST', `/${campaignId}/maps`, gm, { ...NEW_MAP, widthCells: 201 });
    expect(tooBig.status).toBe(400);
    expect(await json(tooBig)).toMatchObject({ code: 'maps.invalidInput' });

    const map = await createMap();
    const onTokens = await call('POST', `/${campaignId}/maps/${map.id}/objects`, gm, {
      layer: 'tokens',
      shape: RECT,
    });
    expect(onTokens.status).toBe(400);

    for (const invalid of [
      { style: { stroke: 'red', fill: null, strokeWidth: 1, opacity: 1 } },
      { style: { stroke: '#ff0000', fill: null, strokeWidth: 21, opacity: 1 } },
      { zIndex: 2 ** 31 },
    ]) {
      const response = await call('POST', `/${campaignId}/maps/${map.id}/objects`, gm, {
        layer: 'decor',
        shape: RECT,
        ...invalid,
      });
      expect([invalid, response.status]).toEqual([invalid, 400]);
    }
  });
});
