import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { Db } from '../../db/client.ts';
import { asset, map, map_layer, map_object } from '../../db/schema/index.ts';
import type { AssetRepository } from './asset.repository.ts';
import type { Asset, AssetMimeType } from './assets.types.ts';

type AssetRow = typeof asset.$inferSelect;

function toAsset(row: AssetRow): Asset {
  return { ...row, mimeType: row.mimeType as AssetMimeType };
}

export class DrizzleAssetRepository implements AssetRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  async insert(newAsset: Asset): Promise<Asset> {
    const [row] = await this.db
      .insert(asset)
      .values(newAsset)
      .onConflictDoNothing({ target: [asset.campaignId, asset.sha256] })
      .returning();
    if (row) {
      return toAsset(row);
    }
    const existing = await this.findBySha256(newAsset.campaignId, newAsset.sha256);
    if (!existing) {
      throw new Error(`Asset ${newAsset.sha256} vanished during import`);
    }
    return existing;
  }

  async findById(campaignId: string, assetId: string): Promise<Asset | null> {
    const [row] = await this.db
      .select()
      .from(asset)
      .where(and(eq(asset.campaignId, campaignId), eq(asset.id, assetId)))
      .limit(1);
    return row ? toAsset(row) : null;
  }

  async findBySha256(campaignId: string, sha256: string): Promise<Asset | null> {
    const [row] = await this.db
      .select()
      .from(asset)
      .where(and(eq(asset.campaignId, campaignId), eq(asset.sha256, sha256)))
      .limit(1);
    return row ? toAsset(row) : null;
  }

  async listForCampaign(campaignId: string): Promise<Asset[]> {
    const rows = await this.db
      .select()
      .from(asset)
      .where(eq(asset.campaignId, campaignId))
      .orderBy(asc(asset.createdAt), asc(asset.id));
    return rows.map(toAsset);
  }

  async delete(campaignId: string, assetId: string): Promise<boolean> {
    const rows = await this.db
      .delete(asset)
      .where(and(eq(asset.campaignId, campaignId), eq(asset.id, assetId)))
      .returning({ id: asset.id });
    return rows.length > 0;
  }

  async countBySha256(sha256: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(asset)
      .where(eq(asset.sha256, sha256));
    return row?.total ?? 0;
  }

  async isVisibleToPlayers(assetId: string): Promise<boolean> {
    const background = await this.db
      .select({ id: map.id })
      .from(map)
      .where(and(eq(map.backgroundAssetId, assetId), eq(map.active, true)))
      .limit(1);
    if (background.length > 0) {
      return true;
    }
    const objects = await this.db
      .select({ id: map_object.id })
      .from(map_object)
      .innerJoin(map_layer, eq(map_layer.id, map_object.layerId))
      .innerJoin(map, eq(map.id, map_layer.mapId))
      .where(and(eq(map_object.assetId, assetId), eq(map.active, true), ne(map_layer.kind, 'gm')))
      .limit(1);
    return objects.length > 0;
  }
}
