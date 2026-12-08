import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { jpegHeader, pngHeader, webpHeader } from '../../test/images.ts';
import { InMemoryCampaignRepository } from '../campaigns/campaign.repository.memory.ts';
import { CampaignAccess } from '../campaigns/campaigns.access.ts';
import { CampaignNotFoundError, NotGameMasterError } from '../campaigns/campaigns.errors.ts';
import type { AssetRepository } from './asset.repository.ts';
import { AssetNotFoundError, ImageTooLargeError, UnsupportedImageError } from './assets.errors.ts';
import { AssetsService } from './assets.service.ts';
import type { Asset } from './assets.types.ts';
import { InMemoryFileStore } from './file-store.memory.ts';

class InMemoryAssetRepository implements AssetRepository {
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

const NOW = new Date('2026-12-08T10:00:00Z');
const CREDIT = 'Gina, CC BY 4.0';
const MAP_IMAGE = webpHeader(3000, 2000);

function sha256Of(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex');
}

let campaigns: InMemoryCampaignRepository;
let assets: InMemoryAssetRepository;
let files: InMemoryFileStore;
let service: AssetsService;

beforeEach(async () => {
  campaigns = new InMemoryCampaignRepository();
  assets = new InMemoryAssetRepository();
  files = new InMemoryFileStore();
  service = new AssetsService(assets, files, new CampaignAccess(campaigns), () => NOW);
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

describe('AssetsService.import', () => {
  it('enregistre le fichier sous son empreinte et décrit l’image', async () => {
    const asset = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });

    const sha256 = sha256Of(MAP_IMAGE);
    expect(asset).toEqual({
      id: expect.any(String),
      campaignId: 'campaign',
      uploadedBy: 'gm',
      mimeType: 'image/webp',
      sizeBytes: MAP_IMAGE.length,
      sha256,
      widthPx: 3000,
      heightPx: 2000,
      credit: CREDIT,
      createdAt: NOW,
    });
    expect([...files.files.keys()]).toEqual([`${sha256}.webp`]);
  });

  it('renvoie l’image existante si la campagne a déjà le même fichier', async () => {
    const first = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });
    const again = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: 'Other' });

    expect(again).toEqual(first);
    expect(assets.assets.size).toBe(1);
  });

  it('partage le fichier entre deux campagnes, avec une ligne chacune', async () => {
    const mine = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });
    const theirs = await service.import('other', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });

    expect(theirs.id).not.toBe(mine.id);
    expect(files.files.size).toBe(1);
  });

  it('refuse les autres formats et les images trop grandes', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    await expect(service.import('campaign', 'gm', { bytes: svg, credit: CREDIT })).rejects.toThrow(
      UnsupportedImageError,
    );
    await expect(
      service.import('campaign', 'gm', { bytes: pngHeader(16_385, 100), credit: CREDIT }),
    ).rejects.toThrow(ImageTooLargeError);
    await expect(
      service.import('campaign', 'gm', { bytes: jpegHeader(100, 16_385), credit: CREDIT }),
    ).rejects.toThrow(ImageTooLargeError);
    const heavy = Buffer.concat([pngHeader(100, 100), Buffer.alloc(20 * 1024 * 1024)]);
    await expect(
      service.import('campaign', 'gm', { bytes: heavy, credit: CREDIT }),
    ).rejects.toThrow(ImageTooLargeError);

    expect(assets.assets.size).toBe(0);
    expect(files.files.size).toBe(0);
  });

  it('réserve l’import au MJ', async () => {
    await expect(
      service.import('campaign', 'player', { bytes: MAP_IMAGE, credit: CREDIT }),
    ).rejects.toThrow(NotGameMasterError);
    await expect(
      service.import('campaign', 'stranger', { bytes: MAP_IMAGE, credit: CREDIT }),
    ).rejects.toThrow(CampaignNotFoundError);
    expect(files.files.size).toBe(0);
  });
});

describe('AssetsService : visibilité pour les joueurs', () => {
  it('ne montre au joueur que les images affichées sur une carte active', async () => {
    const shown = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });
    const hidden = await service.import('campaign', 'gm', {
      bytes: pngHeader(500, 500),
      credit: CREDIT,
    });
    assets.visibleToPlayers.add(shown.id);

    expect(await service.list('campaign', 'gm')).toHaveLength(2);
    expect((await service.list('campaign', 'player')).map(({ id }) => id)).toEqual([shown.id]);

    const opened = await service.open('campaign', shown.id, 'player');
    expect(opened.asset.id).toBe(shown.id);
    expect(Buffer.from(opened.bytes)).toEqual(MAP_IMAGE);
    await expect(service.open('campaign', hidden.id, 'player')).rejects.toThrow(AssetNotFoundError);
    await expect(service.open('campaign', hidden.id, 'gm')).resolves.toMatchObject({
      asset: { id: hidden.id },
    });
  });

  it('cache tout aux non-membres et aux autres campagnes', async () => {
    const asset = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });

    await expect(service.list('campaign', 'stranger')).rejects.toThrow(CampaignNotFoundError);
    await expect(service.open('campaign', asset.id, 'stranger')).rejects.toThrow(
      CampaignNotFoundError,
    );
    await expect(service.open('other', asset.id, 'gm')).rejects.toThrow(AssetNotFoundError);
  });
});

describe('AssetsService.delete', () => {
  it('efface le fichier quand plus aucune campagne ne l’utilise', async () => {
    const mine = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });
    const theirs = await service.import('other', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });

    await service.delete('campaign', mine.id, 'gm');
    expect(files.files.size).toBe(1);
    await expect(service.open('campaign', mine.id, 'gm')).rejects.toThrow(AssetNotFoundError);

    await service.delete('other', theirs.id, 'gm');
    expect(files.files.size).toBe(0);
  });

  it('réserve la suppression au MJ de la campagne de l’image', async () => {
    const asset = await service.import('campaign', 'gm', { bytes: MAP_IMAGE, credit: CREDIT });

    await expect(service.delete('campaign', asset.id, 'player')).rejects.toThrow(
      NotGameMasterError,
    );
    await expect(service.delete('other', asset.id, 'gm')).rejects.toThrow(AssetNotFoundError);
    expect(assets.assets.size).toBe(1);
  });
});
