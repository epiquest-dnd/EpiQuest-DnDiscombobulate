import type {
  GameMap,
  MapChanges,
  MapLayer,
  MapObject,
  StoredMapObjectChanges,
} from './maps.types.ts';

export interface MapRepository {
  insertWithLayers(map: GameMap, layers: MapLayer[]): Promise<void>;
  listForCampaign(campaignId: string): Promise<GameMap[]>;
  findById(campaignId: string, mapId: string): Promise<GameMap | null>;
  update(campaignId: string, mapId: string, changes: MapChanges): Promise<GameMap | null>;
  setActive(campaignId: string, mapId: string, active: boolean): Promise<boolean>;
  listLayers(mapId: string): Promise<MapLayer[]>;
  listObjects(mapId: string): Promise<MapObject[]>;
  findObject(mapId: string, objectId: string): Promise<MapObject | null>;
  insertObject(object: MapObject): Promise<void>;
  updateObject(
    mapId: string,
    objectId: string,
    changes: StoredMapObjectChanges,
  ): Promise<MapObject | null>;
  deleteObject(mapId: string, objectId: string): Promise<boolean>;
}
