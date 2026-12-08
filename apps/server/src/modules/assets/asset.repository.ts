import type { Asset } from './assets.types.ts';

export interface AssetRepository {
  insert(asset: Asset): Promise<Asset>;
  findById(campaignId: string, assetId: string): Promise<Asset | null>;
  findBySha256(campaignId: string, sha256: string): Promise<Asset | null>;
  listForCampaign(campaignId: string): Promise<Asset[]>;
  delete(campaignId: string, assetId: string): Promise<boolean>;
  countBySha256(sha256: string): Promise<number>;
  isVisibleToPlayers(assetId: string): Promise<boolean>;
}
