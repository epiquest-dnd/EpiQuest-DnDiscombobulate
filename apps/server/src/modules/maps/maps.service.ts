import { v7 } from 'uuid';
import type { CampaignAccess } from '../campaigns/campaigns.access.ts';
import type { AssetRepository } from '../assets/asset.repository.ts';
import type { MapRepository } from './map.repository.ts';
import { MapAssetNotFoundError, MapNotFoundError, MapObjectNotFoundError } from './maps.errors.ts';
import type { Asset } from '../assets/assets.types.ts';
import type {
  CreateMapInput,
  CreateMapObjectInput,
  GameMap,
  LayerKind,
  MapChanges,
  MapDetail,
  MapLayer,
  MapObject,
  MapObjectChanges,
  ObjectLayerKind,
} from './maps.types.ts';

const LAYER_ORDER: LayerKind[] = ['background', 'decor', 'tokens', 'gm'];

export class MapsService {
  private readonly mapRepository: MapRepository;
  private readonly campaignAccess: CampaignAccess;
  private readonly assetRepository: AssetRepository;
  private readonly now: () => Date;

  constructor(
    mapRepository: MapRepository,
    campaignAccess: CampaignAccess,
    assetRepository: AssetRepository,
    now: () => Date = () => new Date(),
  ) {
    this.mapRepository = mapRepository;
    this.campaignAccess = campaignAccess;
    this.assetRepository = assetRepository;
    this.now = now;
  }

  async list(campaignId: string, userId: string): Promise<GameMap[]> {
    const { role } = await this.campaignAccess.requireMember(campaignId, userId);
    const maps = await this.mapRepository.listForCampaign(campaignId);
    if (role === 'gm') {
      return maps;
    }
    return maps.filter((map) => map.active);
  }

  async create(campaignId: string, userId: string, input: CreateMapInput): Promise<GameMap> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    const now = this.now();
    const map: GameMap = {
      ...input,
      id: v7(),
      campaignId,
      fogEnabled: false,
      active: false,
      backgroundAssetId: null,
      backgroundOffset: { x: 0, y: 0 },
      createdAt: now,
      updatedAt: now,
    };
    const layers: MapLayer[] = LAYER_ORDER.map((kind, sortOrder) => ({
      id: v7(),
      mapId: map.id,
      kind,
      sortOrder,
    }));

    await this.mapRepository.insertWithLayers(map, layers);
    return map;
  }

  async get(campaignId: string, mapId: string, userId: string): Promise<MapDetail> {
    const { role } = await this.campaignAccess.requireMember(campaignId, userId);
    const map = await this.requireMap(campaignId, mapId);
    if (role === 'player' && !map.active) {
      throw new MapNotFoundError();
    }
    const [layers, objects] = await Promise.all([
      this.mapRepository.listLayers(map.id),
      this.mapRepository.listObjects(map.id),
    ]);
    if (role === 'player') {
      return {
        map,
        layers: layers.filter((layer) => layer.kind !== 'gm'),
        objects: objects.filter((object) => object.layer !== 'gm'),
      };
    }
    return { map, layers, objects };
  }

  async update(
    campaignId: string,
    mapId: string,
    userId: string,
    changes: MapChanges,
  ): Promise<GameMap> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    if (changes.backgroundAssetId) {
      await this.requireAsset(campaignId, changes.backgroundAssetId);
    }
    const updatedMap = await this.mapRepository.update(campaignId, mapId, changes);
    if (!updatedMap) {
      throw new MapNotFoundError();
    }
    return updatedMap;
  }

  async setActive(
    campaignId: string,
    mapId: string,
    userId: string,
    active: boolean,
  ): Promise<void> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    const found = await this.mapRepository.setActive(campaignId, mapId, active);
    if (!found) {
      throw new MapNotFoundError();
    }
  }

  async createObject(
    campaignId: string,
    mapId: string,
    userId: string,
    input: CreateMapObjectInput,
  ): Promise<MapObject> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    await this.requireMap(campaignId, mapId);
    if (input.assetId) {
      await this.requireAsset(campaignId, input.assetId);
    }
    const now = this.now();
    const object: MapObject = {
      id: v7(),
      mapId,
      layerId: await this.layerIdFor(mapId, input.layer),
      layer: input.layer,
      assetId: input.assetId ?? null,
      shape: input.shape,
      style: input.style ?? null,
      zIndex: input.zIndex ?? 0,
      label: input.label ?? null,
      createdAt: now,
      updatedAt: now,
    };
    await this.mapRepository.insertObject(object);
    return object;
  }

  async updateObject(
    campaignId: string,
    mapId: string,
    objectId: string,
    userId: string,
    changes: MapObjectChanges,
  ): Promise<MapObject> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    await this.requireMap(campaignId, mapId);
    if (changes.assetId) {
      await this.requireAsset(campaignId, changes.assetId);
    }
    const updated = await this.mapRepository.updateObject(mapId, objectId, {
      layerId: changes.layer ? await this.layerIdFor(mapId, changes.layer) : undefined,
      assetId: changes.assetId,
      shape: changes.shape,
      style: changes.style,
      zIndex: changes.zIndex,
      label: changes.label,
    });
    if (!updated) {
      throw new MapObjectNotFoundError();
    }
    return updated;
  }

  async deleteObject(
    campaignId: string,
    mapId: string,
    objectId: string,
    userId: string,
  ): Promise<void> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    await this.requireMap(campaignId, mapId);
    const deleted = await this.mapRepository.deleteObject(mapId, objectId);
    if (!deleted) {
      throw new MapObjectNotFoundError();
    }
  }

  private async requireMap(campaignId: string, mapId: string): Promise<GameMap> {
    const map = await this.mapRepository.findById(campaignId, mapId);
    if (!map) {
      throw new MapNotFoundError();
    }
    return map;
  }

  private async layerIdFor(mapId: string, kind: ObjectLayerKind): Promise<string> {
    const layers = await this.mapRepository.listLayers(mapId);
    const layer = layers.find((candidate) => candidate.kind === kind);
    if (!layer) {
      throw new MapNotFoundError();
    }
    return layer.id;
  }

  private async requireAsset(campaignId: string, assetId: string): Promise<Asset> {
    const asset = await this.assetRepository.findById(campaignId, assetId);
    if (!asset) {
      throw new MapAssetNotFoundError();
    }
    return asset;
  }
}
