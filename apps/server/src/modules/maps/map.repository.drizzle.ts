import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { map, map_layer, map_object } from '../../db/schema/index.ts';
import type { MapRepository } from './map.repository.ts';
import type {
  GameMap,
  LayerKind,
  MapChanges,
  MapLayer,
  MapObject,
  ObjectLayerKind,
  StoredMapObjectChanges,
} from './maps.types.ts';

type MapObjectRow = typeof map_object.$inferSelect;

function objectLayer(kind: LayerKind): ObjectLayerKind {
  if (kind === 'tokens') {
    throw new Error('A map object cannot live on the tokens layer');
  }
  return kind;
}

function toMapObject(row: MapObjectRow, mapId: string, kind: LayerKind): MapObject {
  return { ...row, mapId, layer: objectLayer(kind) };
}

export class DrizzleMapRepository implements MapRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async insertWithLayers(newMap: GameMap, layers: MapLayer[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(map).values(newMap);
      await tx.insert(map_layer).values(layers);
    });
  }

  async listForCampaign(campaignId: string): Promise<GameMap[]> {
    return this.db
      .select()
      .from(map)
      .where(eq(map.campaignId, campaignId))
      .orderBy(asc(map.createdAt));
  }

  async findById(campaignId: string, mapId: string): Promise<GameMap | null> {
    const [row] = await this.db
      .select()
      .from(map)
      .where(and(eq(map.campaignId, campaignId), eq(map.id, mapId)))
      .limit(1);
    return row ?? null;
  }

  async update(campaignId: string, mapId: string, changes: MapChanges): Promise<GameMap | null> {
    const [row] = await this.db
      .update(map)
      .set(changes)
      .where(and(eq(map.campaignId, campaignId), eq(map.id, mapId)))
      .returning();
    return row ?? null;
  }

  async setActive(campaignId: string, mapId: string, active: boolean): Promise<boolean> {
    const rows = await this.db
      .update(map)
      .set({ active })
      .where(and(eq(map.campaignId, campaignId), eq(map.id, mapId)))
      .returning({ id: map.id });
    return rows.length > 0;
  }

  async listLayers(mapId: string): Promise<MapLayer[]> {
    return this.db
      .select()
      .from(map_layer)
      .where(eq(map_layer.mapId, mapId))
      .orderBy(asc(map_layer.sortOrder));
  }

  async listObjects(mapId: string): Promise<MapObject[]> {
    const rows = await this.db
      .select({ object: map_object, kind: map_layer.kind })
      .from(map_object)
      .innerJoin(map_layer, eq(map_layer.id, map_object.layerId))
      .where(eq(map_layer.mapId, mapId))
      .orderBy(asc(map_object.zIndex), asc(map_object.createdAt), asc(map_object.id));
    return rows.map(({ object, kind }) => toMapObject(object, mapId, kind));
  }

  async findObject(mapId: string, objectId: string): Promise<MapObject | null> {
    const [row] = await this.db
      .select({ object: map_object, kind: map_layer.kind })
      .from(map_object)
      .innerJoin(map_layer, eq(map_layer.id, map_object.layerId))
      .where(and(eq(map_layer.mapId, mapId), eq(map_object.id, objectId)))
      .limit(1);
    return row ? toMapObject(row.object, mapId, row.kind) : null;
  }

  async insertObject({ mapId: _mapId, layer: _layer, ...object }: MapObject): Promise<void> {
    await this.db.insert(map_object).values(object);
  }

  async updateObject(
    mapId: string,
    objectId: string,
    changes: StoredMapObjectChanges,
  ): Promise<MapObject | null> {
    const rows = await this.db
      .update(map_object)
      .set(changes)
      .where(and(eq(map_object.id, objectId), inArray(map_object.layerId, this.layerIdsOf(mapId))))
      .returning({ id: map_object.id });
    return rows.length > 0 ? this.findObject(mapId, objectId) : null;
  }

  async deleteObject(mapId: string, objectId: string): Promise<boolean> {
    const rows = await this.db
      .delete(map_object)
      .where(and(eq(map_object.id, objectId), inArray(map_object.layerId, this.layerIdsOf(mapId))))
      .returning({ id: map_object.id });
    return rows.length > 0;
  }

  private layerIdsOf(mapId: string) {
    return this.db.select({ id: map_layer.id }).from(map_layer).where(eq(map_layer.mapId, mapId));
  }
}
