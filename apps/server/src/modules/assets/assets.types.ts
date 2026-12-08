import type { AssetMimeTypeDto } from '@epiquest/shared';

export type AssetMimeType = AssetMimeTypeDto;

export type Asset = {
  id: string;
  campaignId: string;
  uploadedBy: string | null;
  mimeType: AssetMimeType;
  sizeBytes: number;
  sha256: string;
  widthPx: number;
  heightPx: number;
  credit: string;
  createdAt: Date;
};

export type ImportAssetInput = {
  bytes: Uint8Array;
  credit: string;
};

export type ImageInfo = {
  mimeType: AssetMimeType;
  widthPx: number;
  heightPx: number;
};

export type AssetFile = {
  asset: Asset;
  bytes: Uint8Array;
};
