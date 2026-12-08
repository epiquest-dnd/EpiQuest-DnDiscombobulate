import { v7 } from 'uuid';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, resetDb } from '../../test/db.ts';
import { DrizzleCampaignRepository } from '../campaigns/campaign.repository.drizzle.ts';
import { DrizzleMapRepository } from '../maps/map.repository.drizzle.ts';
import type { GameMap, LayerKind, MapLayer } from '../maps/maps.types.ts';
import { DrizzleUserRepository } from '../users/user.repository.drizzle.ts';
import { DrizzleAssetRepository } from './asset.repository.drizzle.ts';
import type { Asset } from './assets.types.ts';

const { db, close } = createTestDb();
const users = new DrizzleUserRepository(db);
const campaigns = new DrizzleCampaignRepository(db);
const maps = new DrizzleMapRepository(db);
const repository = new DrizzleAssetRepository(db);

const NOW = new Date('2026-12-08T10:00:00Z');
let gmId: string;
let campaignId: string;
let otherCampaignId: string;

async function newCampaign() {
  const id = v7();
  await campaigns.insertWithGameMaster(
    {
      id,
      name: 'The Lost Mine',
      description: null,
      inviteExpiresAt: null,
      version: 0,
      nextLogSeq: 0,
      createdAt: NOW,
      updatedAt: NOW,
    },
    gmId,
  );
  return id;
}

async function newAsset(inCampaign: string, sha256: string) {
  const asset: Asset = {
    id: v7(),
    campaignId: inCampaign,
    uploadedBy: gmId,
    mimeType: 'image/webp',
    sizeBytes: 123_456,
    sha256,
    widthPx: 3000,
    heightPx: 2000,
    credit: 'Gina, CC BY 4.0',
    createdAt: NOW,
  };
  await repository.insert(asset);
  return asset;
}

async function newMap(changes: Partial<GameMap> = {}) {
  const map: GameMap = {
    id: v7(),
    campaignId,
    name: 'Crypt',
    gridType: 'square',
    widthCells: 30,
    heightCells: 20,
    cellPx: 100,
    cellFt: 5,
    fogEnabled: false,
    active: false,
    backgroundAssetId: null,
    backgroundOffset: { x: 0, y: 0 },
    createdAt: NOW,
    updatedAt: NOW,
    ...changes,
  };
  const kinds: LayerKind[] = ['background', 'decor', 'tokens', 'gm'];
  const layers: MapLayer[] = kinds.map((kind, sortOrder) => ({
    id: v7(),
    mapId: map.id,
    kind,
    sortOrder,
  }));
  await maps.insertWithLayers(map, layers);
  return { map, layers };
}

async function placeObject(map: GameMap, layer: MapLayer, assetId: string) {
  await maps.insertObject({
    id: v7(),
    mapId: map.id,
    layerId: layer.id,
    layer: layer.kind === 'tokens' ? 'decor' : layer.kind,
    assetId,
    shape: { kind: 'rect', x: 0, y: 0, width: 1, height: 1, rotation: 0 },
    style: null,
    zIndex: 0,
    label: null,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

beforeEach(async () => {
  await resetDb(db);
  gmId = v7();
  await users.insert(
    {
      id: gmId,
      role: 'user',
      email: 'gina@example.com',
      displayName: 'Gina',
      locale: 'en',
      preferences: {},
      createdAt: NOW,
      updatedAt: NOW,
    },
    'hash',
  );
  campaignId = await newCampaign();
  otherCampaignId = await newCampaign();
});

afterAll(close);

describe('DrizzleAssetRepository', () => {
  it('enregistre une image et la retrouve dans sa campagne seulement', async () => {
    const asset = await newAsset(campaignId, 'a'.repeat(64));

    expect(await repository.findById(campaignId, asset.id)).toEqual(asset);
    expect(await repository.findBySha256(campaignId, asset.sha256)).toEqual(asset);
    expect(await repository.listForCampaign(campaignId)).toEqual([asset]);

    expect(await repository.findById(otherCampaignId, asset.id)).toBeNull();
    expect(await repository.findBySha256(otherCampaignId, asset.sha256)).toBeNull();
    expect(await repository.listForCampaign(otherCampaignId)).toEqual([]);
    expect(await repository.delete(otherCampaignId, asset.id)).toBe(false);
  });

  it('compte les campagnes qui partagent un fichier', async () => {
    const sha256 = 'b'.repeat(64);
    const first = await newAsset(campaignId, sha256);
    await newAsset(otherCampaignId, sha256);
    expect(await repository.countBySha256(sha256)).toBe(2);

    expect(await repository.delete(campaignId, first.id)).toBe(true);
    expect(await repository.countBySha256(sha256)).toBe(1);
  });

  it('retire l’image des cartes et des objets quand elle est supprimée', async () => {
    const asset = await newAsset(campaignId, 'c'.repeat(64));
    const { map, layers } = await newMap({ backgroundAssetId: asset.id });
    await placeObject(map, layers[1]!, asset.id);

    await repository.delete(campaignId, asset.id);

    expect((await maps.findById(campaignId, map.id))!.backgroundAssetId).toBeNull();
    expect((await maps.listObjects(map.id))[0]!.assetId).toBeNull();
  });

  it('ne montre aux joueurs que les images visibles sur une carte active', async () => {
    const unused = await newAsset(campaignId, 'd'.repeat(64));
    const background = await newAsset(campaignId, 'e'.repeat(64));
    const decor = await newAsset(campaignId, 'f'.repeat(64));
    const secret = await newAsset(campaignId, '0'.repeat(64));

    const { map, layers } = await newMap({ backgroundAssetId: background.id });
    await placeObject(map, layers[1]!, decor.id);
    await placeObject(map, layers[3]!, secret.id);

    for (const asset of [unused, background, decor, secret]) {
      expect(await repository.isVisibleToPlayers(asset.id)).toBe(false);
    }

    await maps.setActive(campaignId, map.id, true);

    expect(await repository.isVisibleToPlayers(unused.id)).toBe(false);
    expect(await repository.isVisibleToPlayers(background.id)).toBe(true);
    expect(await repository.isVisibleToPlayers(decor.id)).toBe(true);
    expect(await repository.isVisibleToPlayers(secret.id)).toBe(false);
  });
});
