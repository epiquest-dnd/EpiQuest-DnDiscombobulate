import { v7 } from 'uuid';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, resetDb } from '../../test/db.ts';
import { DrizzleCampaignRepository } from '../campaigns/campaign.repository.drizzle.ts';
import { DrizzleUserRepository } from '../users/user.repository.drizzle.ts';
import { DrizzleMapRepository } from './map.repository.drizzle.ts';
import type { GameMap, LayerKind, MapLayer, MapObject } from './maps.types.ts';

const { db, close } = createTestDb();
const users = new DrizzleUserRepository(db);
const campaigns = new DrizzleCampaignRepository(db);
const repository = new DrizzleMapRepository(db);

const NOW = new Date('2026-12-03T10:00:00Z');
let campaignId: string;
let otherCampaignId: string;

async function newCampaign(gameMasterId: string) {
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
    gameMasterId,
  );
  return id;
}

async function newMap(inCampaign = campaignId) {
  const map: GameMap = {
    id: v7(),
    campaignId: inCampaign,
    name: 'Crypt',
    gridType: 'hex',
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
  };
  const kinds: LayerKind[] = ['background', 'decor', 'tokens', 'gm'];
  const layers: MapLayer[] = kinds.map((kind, sortOrder) => ({
    id: v7(),
    mapId: map.id,
    kind,
    sortOrder,
  }));
  await repository.insertWithLayers(map, layers);
  return { map, layers };
}

async function newObject(map: GameMap, layer: MapLayer, label: string, zIndex = 0) {
  const object: MapObject = {
    id: v7(),
    mapId: map.id,
    layerId: layer.id,
    layer: layer.kind === 'tokens' ? 'decor' : layer.kind,
    assetId: null,
    shape: { kind: 'rect', x: 1.5, y: 2, width: 1, height: 1, rotation: 90 },
    style: { stroke: '#112233', fill: null, strokeWidth: 1.5, opacity: 0.75 },
    zIndex,
    label,
    createdAt: NOW,
    updatedAt: NOW,
  };
  await repository.insertObject(object);
  return object;
}

beforeEach(async () => {
  await resetDb(db);
  const gmId = v7();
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
  campaignId = await newCampaign(gmId);
  otherCampaignId = await newCampaign(gmId);
});

afterAll(close);

describe('DrizzleMapRepository : cartes', () => {
  it('enregistre la carte et ses calques, et la relit', async () => {
    const { map, layers } = await newMap();

    expect(await repository.findById(campaignId, map.id)).toEqual(map);
    expect(await repository.listLayers(map.id)).toEqual(layers);
    expect(await repository.listForCampaign(campaignId)).toEqual([map]);
  });

  it('ne trouve pas une carte depuis une autre campagne', async () => {
    const { map } = await newMap();

    expect(await repository.findById(otherCampaignId, map.id)).toBeNull();
    expect(await repository.listForCampaign(otherCampaignId)).toEqual([]);
    expect(await repository.update(otherCampaignId, map.id, { name: 'x' })).toBeNull();
    expect(await repository.setActive(otherCampaignId, map.id, true)).toBe(false);
  });

  it('modifie la carte et la rend active', async () => {
    const { map } = await newMap();

    const updated = await repository.update(campaignId, map.id, {
      name: 'Deep crypt',
      backgroundOffset: { x: 0.5, y: 0 },
    });
    expect(updated).toMatchObject({ name: 'Deep crypt', backgroundOffset: { x: 0.5, y: 0 } });
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(NOW.getTime());

    expect(await repository.setActive(campaignId, map.id, true)).toBe(true);
    expect((await repository.findById(campaignId, map.id))!.active).toBe(true);
  });
});

describe('DrizzleMapRepository : objets', () => {
  it('relit les objets avec leur calque', async () => {
    const { map, layers } = await newMap();
    const altar = await newObject(map, layers[1]!, 'Altar', 1);
    const trap = await newObject(map, layers[3]!, 'Hidden trap');

    expect(await repository.listObjects(map.id)).toEqual([trap, altar]);
    expect(await repository.findObject(map.id, trap.id)).toEqual(trap);
  });

  it('déplace un objet de calque et le supprime', async () => {
    const { map, layers } = await newMap();
    const object = await newObject(map, layers[1]!, 'Altar');

    const moved = await repository.updateObject(map.id, object.id, {
      layerId: layers[3]!.id,
      label: null,
    });
    expect(moved).toMatchObject({
      id: object.id,
      layerId: layers[3]!.id,
      layer: 'gm',
      label: null,
    });

    expect(await repository.deleteObject(map.id, object.id)).toBe(true);
    expect(await repository.findObject(map.id, object.id)).toBeNull();
  });

  it("ne touche pas à l'objet d'une autre carte", async () => {
    const { map, layers } = await newMap();
    const { map: other } = await newMap();
    const object = await newObject(map, layers[1]!, 'Altar');

    expect(await repository.findObject(other.id, object.id)).toBeNull();
    expect(await repository.updateObject(other.id, object.id, { label: 'x' })).toBeNull();
    expect(await repository.deleteObject(other.id, object.id)).toBe(false);
    expect(await repository.findObject(map.id, object.id)).toEqual(object);
  });
});
