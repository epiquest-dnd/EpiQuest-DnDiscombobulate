import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryAssetRepository } from '../assets/asset.repository.memory.ts';
import type { Asset } from '../assets/assets.types.ts';
import { InMemoryCampaignRepository } from '../campaigns/campaign.repository.memory.ts';
import { CampaignAccess } from '../campaigns/campaigns.access.ts';
import { CampaignNotFoundError, NotGameMasterError } from '../campaigns/campaigns.errors.ts';
import type { MapRepository } from './map.repository.ts';
import { MapAssetNotFoundError, MapNotFoundError, MapObjectNotFoundError } from './maps.errors.ts';
import { MapsService } from './maps.service.ts';
import type {
  CreateMapInput,
  GameMap,
  MapChanges,
  MapLayer,
  MapObject,
  Shape,
  StoredMapObjectChanges,
} from './maps.types.ts';

class InMemoryMapRepository implements MapRepository {
  readonly maps = new Map<string, GameMap>();
  readonly layers: MapLayer[] = [];
  readonly objects = new Map<string, MapObject>();

  async insertWithLayers(map: GameMap, layers: MapLayer[]) {
    this.maps.set(map.id, { ...map });
    this.layers.push(...layers);
  }

  async listForCampaign(campaignId: string) {
    return [...this.maps.values()].filter((map) => map.campaignId === campaignId);
  }

  async findById(campaignId: string, mapId: string) {
    const map = this.maps.get(mapId);
    return map && map.campaignId === campaignId ? { ...map } : null;
  }

  async update(campaignId: string, mapId: string, changes: MapChanges) {
    const map = this.maps.get(mapId);
    if (!map || map.campaignId !== campaignId) return null;
    Object.assign(map, changes);
    return { ...map };
  }

  async setActive(campaignId: string, mapId: string, active: boolean) {
    const map = this.maps.get(mapId);
    if (!map || map.campaignId !== campaignId) return false;
    map.active = active;
    return true;
  }

  async listLayers(mapId: string) {
    return this.layers.filter((layer) => layer.mapId === mapId);
  }

  async listObjects(mapId: string) {
    return [...this.objects.values()]
      .filter((object) => object.mapId === mapId)
      .sort((a, b) => a.zIndex - b.zIndex || a.createdAt.getTime() - b.createdAt.getTime());
  }

  async findObject(mapId: string, objectId: string) {
    const object = this.objects.get(objectId);
    return object && object.mapId === mapId ? { ...object } : null;
  }

  async insertObject(object: MapObject) {
    this.objects.set(object.id, { ...object });
  }

  async updateObject(mapId: string, objectId: string, changes: StoredMapObjectChanges) {
    const object = this.objects.get(objectId);
    if (!object || object.mapId !== mapId) return null;
    if (changes.layerId) {
      const layer = this.layers.find((candidate) => candidate.id === changes.layerId)!;
      object.layerId = layer.id;
      object.layer = layer.kind === 'tokens' ? object.layer : layer.kind;
    }
    if (changes.assetId !== undefined) object.assetId = changes.assetId;
    if (changes.shape) object.shape = changes.shape;
    if (changes.style !== undefined) object.style = changes.style;
    if (changes.zIndex !== undefined) object.zIndex = changes.zIndex;
    if (changes.label !== undefined) object.label = changes.label;
    return { ...object };
  }

  async deleteObject(mapId: string, objectId: string) {
    const object = this.objects.get(objectId);
    if (!object || object.mapId !== mapId) return false;
    return this.objects.delete(objectId);
  }
}

const NOW = new Date('2026-12-03T10:00:00Z');
const NEW_MAP: CreateMapInput = {
  name: 'Crypt',
  gridType: 'square',
  widthCells: 30,
  heightCells: 20,
  cellPx: 100,
  cellFt: 5,
};
const RECT: Shape = { kind: 'rect', x: 2, y: 3, width: 1, height: 1, rotation: 0 };

let campaigns: InMemoryCampaignRepository;
let maps: InMemoryMapRepository;
let assets: InMemoryAssetRepository;
let service: MapsService;

beforeEach(async () => {
  campaigns = new InMemoryCampaignRepository();
  maps = new InMemoryMapRepository();
  assets = new InMemoryAssetRepository();
  service = new MapsService(maps, new CampaignAccess(campaigns), assets, () => NOW);
  for (const id of ['campaign', 'other']) {
    await campaigns.insertWithGameMaster(
      {
        id,
        name: id,
        description: null,
        inviteExpiresAt: null,
        version: 0,
        nextLogSeq: 0,
        createdAt: NOW,
        updatedAt: NOW,
      },
      'gm',
    );
  }
  await campaigns.addMember({
    campaignId: 'campaign',
    userId: 'player',
    role: 'player',
    joinedAt: NOW,
  });
});

describe('MapsService.create', () => {
  it('crée une carte inactive avec ses quatre calques dans l’ordre', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);

    expect(map).toEqual({
      ...NEW_MAP,
      id: expect.any(String),
      campaignId: 'campaign',
      fogEnabled: false,
      active: false,
      backgroundAssetId: null,
      backgroundOffset: { x: 0, y: 0 },
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(maps.layers.map(({ mapId, kind, sortOrder }) => [mapId, kind, sortOrder])).toEqual([
      [map.id, 'background', 0],
      [map.id, 'decor', 1],
      [map.id, 'tokens', 2],
      [map.id, 'gm', 3],
    ]);
  });

  it('réserve la création au MJ', async () => {
    await expect(service.create('campaign', 'player', NEW_MAP)).rejects.toThrow(NotGameMasterError);
    await expect(service.create('campaign', 'stranger', NEW_MAP)).rejects.toThrow(
      CampaignNotFoundError,
    );
    expect(maps.maps.size).toBe(0);
  });
});

describe('MapsService : visibilité pour les joueurs', () => {
  async function mapWithSecrets() {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
      label: 'Altar',
    });
    await service.createObject('campaign', map.id, 'gm', {
      layer: 'gm',
      shape: RECT,
      label: 'Hidden trap',
    });
    return map;
  }

  it('cache les cartes inactives aux joueurs, pas au MJ', async () => {
    const map = await mapWithSecrets();

    expect(await service.list('campaign', 'gm')).toHaveLength(1);
    expect(await service.list('campaign', 'player')).toEqual([]);
    await expect(service.get('campaign', map.id, 'player')).rejects.toThrow(MapNotFoundError);
    expect((await service.get('campaign', map.id, 'gm')).objects).toHaveLength(2);
  });

  it('retire le calque gm et ses objets de la carte active envoyée au joueur', async () => {
    const map = await mapWithSecrets();
    await service.setActive('campaign', map.id, 'gm', true);

    expect((await service.list('campaign', 'player')).map(({ id }) => id)).toEqual([map.id]);
    const detail = await service.get('campaign', map.id, 'player');
    expect(detail.layers.map((layer) => layer.kind)).toEqual(['background', 'decor', 'tokens']);
    expect(detail.objects.map((object) => object.label)).toEqual(['Altar']);
  });

  it('permet plusieurs cartes actives et les cache de nouveau', async () => {
    const first = await service.create('campaign', 'gm', NEW_MAP);
    const second = await service.create('campaign', 'gm', NEW_MAP);
    await service.setActive('campaign', first.id, 'gm', true);
    await service.setActive('campaign', second.id, 'gm', true);
    expect(await service.list('campaign', 'player')).toHaveLength(2);

    await service.setActive('campaign', first.id, 'gm', false);
    expect((await service.list('campaign', 'player')).map(({ id }) => id)).toEqual([second.id]);
  });

  it('cache tout aux non-membres', async () => {
    const map = await mapWithSecrets();

    await expect(service.list('campaign', 'stranger')).rejects.toThrow(CampaignNotFoundError);
    await expect(service.get('campaign', map.id, 'stranger')).rejects.toThrow(
      CampaignNotFoundError,
    );
  });
});

describe('MapsService : modifications réservées au MJ', () => {
  it('refuse toutes les modifications à un joueur', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });

    await expect(service.update('campaign', map.id, 'player', { name: 'Mine' })).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(service.setActive('campaign', map.id, 'player', true)).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(
      service.createObject('campaign', map.id, 'player', { layer: 'decor', shape: RECT }),
    ).rejects.toThrow(NotGameMasterError);
    await expect(
      service.updateObject('campaign', map.id, object.id, 'player', { label: 'Mine' }),
    ).rejects.toThrow(NotGameMasterError);
    await expect(service.deleteObject('campaign', map.id, object.id, 'player')).rejects.toThrow(
      NotGameMasterError,
    );
  });

  it('modifie la carte', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);

    const updated = await service.update('campaign', map.id, 'gm', {
      name: 'Deep crypt',
      backgroundOffset: { x: 0.5, y: -0.25 },
    });
    expect(updated).toMatchObject({ name: 'Deep crypt', backgroundOffset: { x: 0.5, y: -0.25 } });
  });

  it("ne trouve pas une carte d'une autre campagne", async () => {
    const map = await service.create('other', 'gm', NEW_MAP);

    await expect(service.get('campaign', map.id, 'gm')).rejects.toThrow(MapNotFoundError);
    await expect(service.update('campaign', map.id, 'gm', { name: 'x' })).rejects.toThrow(
      MapNotFoundError,
    );
    await expect(service.setActive('campaign', map.id, 'gm', true)).rejects.toThrow(
      MapNotFoundError,
    );
    await expect(
      service.createObject('campaign', map.id, 'gm', { layer: 'decor', shape: RECT }),
    ).rejects.toThrow(MapNotFoundError);
  });
});

describe('MapsService : objets de décor', () => {
  it('place un objet sur le calque demandé', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const decor = maps.layers.find((layer) => layer.mapId === map.id && layer.kind === 'decor')!;

    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });
    expect(object).toEqual({
      id: expect.any(String),
      mapId: map.id,
      layerId: decor.id,
      layer: 'decor',
      assetId: null,
      shape: RECT,
      style: null,
      zIndex: 0,
      label: null,
      createdAt: NOW,
      updatedAt: NOW,
    });
  });

  it('déplace un objet vers le calque MJ, qui disparaît alors pour les joueurs', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    await service.setActive('campaign', map.id, 'gm', true);
    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });

    const moved = await service.updateObject('campaign', map.id, object.id, 'gm', { layer: 'gm' });
    expect(moved.layer).toBe('gm');
    expect((await service.get('campaign', map.id, 'player')).objects).toEqual([]);
  });

  it('renvoie les objets par zIndex et garde le style', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const style = { stroke: '#aa0000', fill: null, strokeWidth: 2, opacity: 0.5 };
    const above = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
      style,
      zIndex: 1,
    });
    const below = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });

    const { objects } = await service.get('campaign', map.id, 'gm');
    expect(objects.map(({ id }) => id)).toEqual([below.id, above.id]);
    expect(objects[1]!.style).toEqual(style);

    await service.updateObject('campaign', map.id, below.id, 'gm', { zIndex: 2, style });
    const reordered = await service.get('campaign', map.id, 'gm');
    expect(reordered.objects.map(({ id }) => id)).toEqual([above.id, below.id]);
    expect(reordered.objects[1]!.style).toEqual(style);
  });

  it("ne modifie ni ne supprime l'objet d'une autre carte", async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const other = await service.create('campaign', 'gm', NEW_MAP);
    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });

    await expect(
      service.updateObject('campaign', other.id, object.id, 'gm', { label: 'x' }),
    ).rejects.toThrow(MapObjectNotFoundError);
    await expect(service.deleteObject('campaign', other.id, object.id, 'gm')).rejects.toThrow(
      MapObjectNotFoundError,
    );

    await service.deleteObject('campaign', map.id, object.id, 'gm');
    await expect(service.deleteObject('campaign', map.id, object.id, 'gm')).rejects.toThrow(
      MapObjectNotFoundError,
    );
  });
});

describe('MapsService : images', () => {
  async function newAsset(campaignId: string) {
    const asset: Asset = {
      id: `${campaignId}-image`,
      campaignId,
      uploadedBy: 'gm',
      mimeType: 'image/webp',
      sizeBytes: 1000,
      sha256: 'a'.repeat(64),
      widthPx: 3000,
      heightPx: 2000,
      credit: 'Gina',
      createdAt: NOW,
    };
    return assets.insert(asset);
  }

  it('pose et retire l’image de fond', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const image = await newAsset('campaign');

    const withBackground = await service.update('campaign', map.id, 'gm', {
      backgroundAssetId: image.id,
    });
    expect(withBackground.backgroundAssetId).toBe(image.id);

    const cleared = await service.update('campaign', map.id, 'gm', { backgroundAssetId: null });
    expect(cleared.backgroundAssetId).toBeNull();
  });

  it('place une image sur un objet, la change et la retire', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const image = await newAsset('campaign');

    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      assetId: image.id,
      shape: RECT,
    });
    expect(object.assetId).toBe(image.id);

    const cleared = await service.updateObject('campaign', map.id, object.id, 'gm', {
      assetId: null,
    });
    expect(cleared.assetId).toBeNull();
  });

  it('refuse une image d’une autre campagne ou inconnue', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);
    const foreign = await newAsset('other');
    const object = await service.createObject('campaign', map.id, 'gm', {
      layer: 'decor',
      shape: RECT,
    });

    await expect(
      service.update('campaign', map.id, 'gm', { backgroundAssetId: foreign.id }),
    ).rejects.toThrow(MapAssetNotFoundError);
    await expect(
      service.createObject('campaign', map.id, 'gm', {
        layer: 'decor',
        assetId: 'unknown',
        shape: RECT,
      }),
    ).rejects.toThrow(MapAssetNotFoundError);
    await expect(
      service.updateObject('campaign', map.id, object.id, 'gm', { assetId: foreign.id }),
    ).rejects.toThrow(MapAssetNotFoundError);
    expect((await service.get('campaign', map.id, 'gm')).map.backgroundAssetId).toBeNull();
  });

  it('vérifie le rôle avant l’image', async () => {
    const map = await service.create('campaign', 'gm', NEW_MAP);

    await expect(
      service.update('campaign', map.id, 'player', { backgroundAssetId: 'unknown' }),
    ).rejects.toThrow(NotGameMasterError);
  });
});
