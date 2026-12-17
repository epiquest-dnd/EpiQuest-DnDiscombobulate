import { assetSchema, type AssetDto } from '@epiquest/shared';
import { apiRequest } from './client.ts';

function assetsPath(campaignId: string) {
  return `/campaigns/${campaignId}/assets`;
}

export async function listAssets(campaignId: string): Promise<AssetDto[]> {
  return assetSchema.array().parse(await apiRequest(assetsPath(campaignId)));
}

export async function importAsset(
  campaignId: string,
  file: File,
  credit: string,
): Promise<AssetDto> {
  const query = new URLSearchParams({ credit });
  return assetSchema.parse(
    await apiRequest(`${assetsPath(campaignId)}?${query}`, { method: 'POST', file }),
  );
}

export async function deleteAsset(campaignId: string, assetId: string): Promise<void> {
  await apiRequest(`${assetsPath(campaignId)}/${assetId}`, { method: 'DELETE' });
}

export function assetUrl(campaignId: string, assetId: string): string {
  return `/api${assetsPath(campaignId)}/${assetId}`;
}
