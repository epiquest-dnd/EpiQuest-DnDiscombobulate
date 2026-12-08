import type { AssetRepository } from './asset.repository.ts';
import type { Asset } from './assets.types.ts';

export class InMemoryAssetRepository implements AssetRepository {
  readonly assets = new Map<string, Asset>();
  readonly visibleToPlayers = new Set<string>();

  async insert(asset: Asset) {
    const existing = await this.findBySha256(asset.campaignId, asset.sha256);
    if (existing) return existing;
    this.assets.set(asset.id, { ...asset });
    return { ...asset };
  }

  async findById(campaignId: string, assetId: string) {
    const asset = this.assets.get(assetId);
    return asset && asset.campaignId === campaignId ? { ...asset } : null;
  }

  async findBySha256(campaignId: string, sha256: string) {
    const asset = [...this.assets.values()].find(
      (candidate) => candidate.campaignId === campaignId && candidate.sha256 === sha256,
    );
    return asset ? { ...asset } : null;
  }

  async listForCampaign(campaignId: string) {
    return [...this.assets.values()].filter((asset) => asset.campaignId === campaignId);
  }

  async delete(campaignId: string, assetId: string) {
    const asset = this.assets.get(assetId);
    if (!asset || asset.campaignId !== campaignId) return false;
    return this.assets.delete(assetId);
  }

  async countBySha256(sha256: string) {
    return [...this.assets.values()].filter((asset) => asset.sha256 === sha256).length;
  }

  async isVisibleToPlayers(assetId: string) {
    return this.visibleToPlayers.has(assetId);
  }
}
