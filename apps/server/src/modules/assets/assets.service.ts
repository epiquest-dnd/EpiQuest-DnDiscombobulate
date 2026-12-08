import type { CampaignAccess } from '../campaigns/campaigns.access.ts';
import type { AssetRepository } from './asset.repository.ts';
import type { Asset, AssetFile, ImportAssetInput } from './assets.types.ts';
import type { FileStore } from './file-store.ts';
import { ASSET_MAX_BYTES, ASSET_MAX_SIDE_PX } from '@epiquest/shared';
import { AssetNotFoundError, ImageTooLargeError, UnsupportedImageError } from './assets.errors.ts';
import { FILE_EXTENSIONS, readImageInfo } from './image-info.ts';
import { createHash } from 'node:crypto';
import { v7 } from 'uuid';

function fileName({ sha256, mimeType }: Pick<Asset, 'sha256' | 'mimeType'>): string {
  return `${sha256}.${FILE_EXTENSIONS[mimeType]}`;
}

export class AssetsService {
  private readonly assetRepository: AssetRepository;
  private readonly fileStore: FileStore;
  private readonly campaignAccess: CampaignAccess;
  private readonly now: () => Date;

  constructor(
    assetRepository: AssetRepository,
    fileStore: FileStore,
    campaignAccess: CampaignAccess,
    now: () => Date = () => new Date(),
  ) {
    this.assetRepository = assetRepository;
    this.fileStore = fileStore;
    this.campaignAccess = campaignAccess;
    this.now = now;
  }

  async import(campaignId: string, userId: string, input: ImportAssetInput): Promise<Asset> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    if (input.bytes.length > ASSET_MAX_BYTES) {
      throw new ImageTooLargeError();
    }
    const imageInfo = readImageInfo(input.bytes);
    if (!imageInfo) {
      throw new UnsupportedImageError();
    }
    if (imageInfo.heightPx > ASSET_MAX_SIDE_PX || imageInfo.widthPx > ASSET_MAX_SIDE_PX) {
      throw new ImageTooLargeError();
    }
    const hash = createHash('sha256');
    hash.update(input.bytes);
    const sha256 = hash.digest('hex');

    const match = await this.assetRepository.findBySha256(campaignId, sha256);
    if (match) {
      return match;
    }
    const newAsset: Asset = {
      id: v7(),
      campaignId: campaignId,
      sha256: sha256,
      uploadedBy: userId,
      sizeBytes: input.bytes.length,
      ...imageInfo,
      credit: input.credit,
      createdAt: this.now(),
    };
    await this.fileStore.save(fileName({ sha256, mimeType: imageInfo.mimeType }), input.bytes);
    return this.assetRepository.insert(newAsset);
  }

  async list(campaignId: string, userId: string): Promise<Asset[]> {
    const { role } = await this.campaignAccess.requireMember(campaignId, userId);
    const images = await this.assetRepository.listForCampaign(campaignId);
    if (role === 'player') {
      const visible = await Promise.all(
        images.map((image) => this.assetRepository.isVisibleToPlayers(image.id)),
      );
      return images.filter((image, index) => visible[index]);
    }
    return images;
  }

  async open(campaignId: string, assetId: string, userId: string): Promise<AssetFile> {
    const { role } = await this.campaignAccess.requireMember(campaignId, userId);
    const asset = await this.assetRepository.findById(campaignId, assetId);

    if (!asset) {
      throw new AssetNotFoundError();
    }
    const visible = await this.assetRepository.isVisibleToPlayers(assetId);

    if (!visible && role === 'player') {
      throw new AssetNotFoundError();
    }
    const file = await this.fileStore.read(fileName(asset));
    if (!file) {
      throw new AssetNotFoundError();
    }
    return { asset, bytes: file };
  }

  async delete(campaignId: string, assetId: string, userId: string): Promise<void> {
    await this.campaignAccess.requireGameMaster(campaignId, userId);
    const asset = await this.assetRepository.findById(campaignId, assetId);
    if (!asset) {
      throw new AssetNotFoundError();
    }
    await this.assetRepository.delete(campaignId, asset.id);
    if ((await this.assetRepository.countBySha256(asset.sha256)) === 0) {
      await this.fileStore.remove(fileName(asset));
    }
  }
}
