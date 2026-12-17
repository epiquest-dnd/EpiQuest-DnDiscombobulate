import {
  mapDetailSchema,
  mapObjectSchema,
  mapSchema,
  mapSummarySchema,
  type CreateMapInput,
  type CreateMapObjectInput,
  type MapDetailDto,
  type MapDto,
  type MapObjectDto,
  type MapSummaryDto,
  type UpdateMapInput,
  type UpdateMapObjectInput,
} from '@epiquest/shared';
import { apiRequest } from './client.ts';

function mapsPath(campaignId: string) {
  return `/campaigns/${campaignId}/maps`;
}

export async function listMaps(campaignId: string): Promise<MapSummaryDto[]> {
  return mapSummarySchema.array().parse(await apiRequest(mapsPath(campaignId)));
}

export async function createMap(campaignId: string, input: CreateMapInput): Promise<MapDto> {
  return mapSchema.parse(await apiRequest(mapsPath(campaignId), { method: 'POST', body: input }));
}

export async function getMap(campaignId: string, mapId: string): Promise<MapDetailDto> {
  return mapDetailSchema.parse(await apiRequest(`${mapsPath(campaignId)}/${mapId}`));
}

export async function updateMap(
  campaignId: string,
  mapId: string,
  input: UpdateMapInput,
): Promise<MapDto> {
  return mapSchema.parse(
    await apiRequest(`${mapsPath(campaignId)}/${mapId}`, { method: 'PATCH', body: input }),
  );
}

export async function setMapActive(
  campaignId: string,
  mapId: string,
  active: boolean,
): Promise<void> {
  await apiRequest(`${mapsPath(campaignId)}/${mapId}/active`, {
    method: active ? 'PUT' : 'DELETE',
  });
}

export async function createMapObject(
  campaignId: string,
  mapId: string,
  input: CreateMapObjectInput,
): Promise<MapObjectDto> {
  return mapObjectSchema.parse(
    await apiRequest(`${mapsPath(campaignId)}/${mapId}/objects`, { method: 'POST', body: input }),
  );
}

export async function updateMapObject(
  campaignId: string,
  mapId: string,
  objectId: string,
  input: UpdateMapObjectInput,
): Promise<MapObjectDto> {
  return mapObjectSchema.parse(
    await apiRequest(`${mapsPath(campaignId)}/${mapId}/objects/${objectId}`, {
      method: 'PATCH',
      body: input,
    }),
  );
}

export async function deleteMapObject(
  campaignId: string,
  mapId: string,
  objectId: string,
): Promise<void> {
  await apiRequest(`${mapsPath(campaignId)}/${mapId}/objects/${objectId}`, { method: 'DELETE' });
}
