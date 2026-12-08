import { z } from 'zod';

export const ASSET_MAX_BYTES = 20 * 1024 * 1024;
export const ASSET_MAX_SIDE_PX = 16_384;
export const ASSET_CREDIT_MAX_LENGTH = 300;
export const ASSET_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const assetMimeTypeSchema = z.enum(ASSET_MIME_TYPES).meta({ id: 'AssetMimeType' });

export const importAssetQuerySchema = z
  .object({
    credit: z.string().trim().min(1).max(ASSET_CREDIT_MAX_LENGTH),
  })
  .meta({ id: 'ImportAssetQuery' });

export const assetSchema = z
  .object({
    id: z.uuid(),
    mimeType: assetMimeTypeSchema,
    sizeBytes: z.int(),
    widthPx: z.int(),
    heightPx: z.int(),
    credit: z.string(),
    uploadedBy: z.uuid().nullable(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: 'Asset' });

export type AssetMimeTypeDto = z.infer<typeof assetMimeTypeSchema>;
export type ImportAssetQuery = z.infer<typeof importAssetQuerySchema>;
export type AssetDto = z.infer<typeof assetSchema>;
