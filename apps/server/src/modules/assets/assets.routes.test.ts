import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { v7 } from 'uuid';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { createTestDb, resetDb } from '../../test/db.ts';
import { pngHeader, webpHeader } from '../../test/images.ts';
import { InMemoryFileStore } from './file-store.memory.ts';

const { db, close } = createTestDb();
const files = new InMemoryFileStore();
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp({ db, fileStore: files }).listen(0);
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

function upload(bytes: Uint8Array, token: string, contentType = 'image/webp', credit = 'Gina') {
  const query = credit ? `?credit=${encodeURIComponent(credit)}` : '';
  return fetch(`${baseUrl}/api/campaigns/${campaignId}/assets${query}`, {
    method: 'POST',
    headers: { 'content-type': contentType, authorization: `Bearer ${token}` },
    body: bytes,
  });
}

async function json<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeEach(async () => {
  await resetDb(db);
  files.files.clear();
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

describe('/api/campaigns/:campaignId/assets', () => {
  it('importe une image, la liste et la renvoie au MJ', async () => {
    const image = webpHeader(3000, 2000);
    const response = await upload(image, gm);
    expect(response.status).toBe(201);
    const asset = await json(response);
    expect(asset).toEqual({
      id: expect.any(String),
      mimeType: 'image/webp',
      sizeBytes: image.length,
      widthPx: 3000,
      heightPx: 2000,
      credit: 'Gina',
      uploadedBy: expect.any(String),
      createdAt: expect.any(String),
    });

    const list = await json<{ id: string }[]>(await call('GET', `/${campaignId}/assets`, gm));
    expect(list.map(({ id }) => id)).toEqual([asset.id]);

    const file = await call('GET', `/${campaignId}/assets/${asset.id}`, gm);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/webp');
    expect(file.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(image);
  });

  it('cache au joueur les images qui ne sont pas sur une carte active', async () => {
    const background = await json(await upload(webpHeader(3000, 2000), gm));
    const secret = await json(await upload(pngHeader(200, 200), gm, 'image/png'));
    const map = await json(
      await call('POST', `/${campaignId}/maps`, gm, {
        name: 'Crypt',
        gridType: 'square',
        widthCells: 30,
        heightCells: 20,
        cellPx: 100,
      }),
    );
    const patched = await call('PATCH', `/${campaignId}/maps/${map.id}`, gm, {
      backgroundAssetId: background.id,
    });
    expect(patched.status).toBe(200);

    expect(await json(await call('GET', `/${campaignId}/assets`, player))).toEqual([]);
    expect((await call('GET', `/${campaignId}/assets/${background.id}`, player)).status).toBe(404);

    await call('PUT', `/${campaignId}/maps/${map.id}/active`, gm);

    const list = await json<{ id: string }[]>(await call('GET', `/${campaignId}/assets`, player));
    expect(list.map(({ id }) => id)).toEqual([background.id]);
    expect((await call('GET', `/${campaignId}/assets/${background.id}`, player)).status).toBe(200);
    const hidden = await call('GET', `/${campaignId}/assets/${secret.id}`, player);
    expect(hidden.status).toBe(404);
    expect(await json(hidden)).toMatchObject({ code: 'assets.notFound' });
  });

  it('réserve l’import et la suppression au MJ et cache tout aux non-membres', async () => {
    const asset = await json(await upload(webpHeader(100, 100), gm));

    const asPlayer = await upload(webpHeader(100, 100), player);
    expect(asPlayer.status).toBe(403);
    expect(await json(asPlayer)).toMatchObject({ code: 'campaigns.gameMasterOnly' });
    expect((await call('DELETE', `/${campaignId}/assets/${asset.id}`, player)).status).toBe(403);

    expect((await upload(webpHeader(100, 100), stranger)).status).toBe(404);
    expect((await call('GET', `/${campaignId}/assets`, stranger)).status).toBe(404);
    expect((await call('GET', `/${campaignId}/assets/${asset.id}`, stranger)).status).toBe(404);
    expect((await call('GET', `/${campaignId}/assets`)).status).toBe(401);
  });

  it('valide le fichier et le crédit', async () => {
    const svg = await upload(Buffer.from('<svg/>'), gm, 'image/png');
    expect(svg.status).toBe(415);
    expect(await json(svg)).toMatchObject({ code: 'assets.unsupportedImage' });

    expect((await upload(Buffer.from('{}'), gm, 'application/json')).status).toBe(415);

    const huge = await upload(pngHeader(16_385, 10), gm, 'image/png');
    expect(huge.status).toBe(413);
    expect(await json(huge)).toMatchObject({ code: 'assets.tooLarge' });

    const heavy = await upload(Buffer.alloc(20 * 1024 * 1024 + 1), gm, 'image/png');
    expect(heavy.status).toBe(413);
    expect(await json(heavy)).toMatchObject({ code: 'request.tooLarge' });

    const noCredit = await upload(webpHeader(100, 100), gm, 'image/webp', '');
    expect(noCredit.status).toBe(400);
    expect(await json(noCredit)).toMatchObject({ code: 'assets.invalidInput' });

    expect(files.files.size).toBe(0);
  });

  it('dédoublonne les imports simultanés de la même image', async () => {
    const image = webpHeader(800, 600);
    const [first, second] = await Promise.all([upload(image, gm), upload(image, gm)]);

    expect([first.status, second.status]).toEqual([201, 201]);
    expect((await json(first)).id).toBe((await json(second)).id);
  });

  it('supprime une image', async () => {
    const asset = await json(await upload(webpHeader(100, 100), gm));
    const path = `/${campaignId}/assets/${asset.id}`;

    expect((await call('DELETE', path, gm)).status).toBe(204);
    expect(files.files.size).toBe(0);
    expect(await json(await call('DELETE', path, gm))).toMatchObject({ code: 'assets.notFound' });
    expect(await json(await call('GET', `/${campaignId}/assets/${v7()}`, gm))).toMatchObject({
      code: 'assets.notFound',
    });
    expect(await json(await call('GET', `/${campaignId}/assets/not-a-uuid`, gm))).toMatchObject({
      code: 'assets.notFound',
    });
  });

  it('refuse sur une carte une image d’une autre campagne', async () => {
    const elsewhere = await json(await call('POST', '/', gm, { name: 'Other campaign' }));
    const foreign = await json(
      await fetch(`${baseUrl}/api/campaigns/${elsewhere.id as string}/assets?credit=Gina`, {
        method: 'POST',
        headers: { 'content-type': 'image/webp', authorization: `Bearer ${gm}` },
        body: webpHeader(100, 100),
      }),
    );
    const map = await json(
      await call('POST', `/${campaignId}/maps`, gm, {
        name: 'Crypt',
        gridType: 'square',
        widthCells: 30,
        heightCells: 20,
        cellPx: 100,
      }),
    );

    const patched = await call('PATCH', `/${campaignId}/maps/${map.id}`, gm, {
      backgroundAssetId: foreign.id,
    });
    expect(patched.status).toBe(400);
    expect(await json(patched)).toMatchObject({ code: 'maps.assetNotFound' });

    const object = await call('POST', `/${campaignId}/maps/${map.id}/objects`, gm, {
      layer: 'decor',
      assetId: foreign.id,
      shape: { kind: 'rect', x: 0, y: 0, width: 1, height: 1 },
    });
    expect(object.status).toBe(400);
    expect(await json(object)).toMatchObject({ code: 'maps.assetNotFound' });
  });
});
