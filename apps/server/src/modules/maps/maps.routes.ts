import {
  createMapInputSchema,
  createMapObjectInputSchema,
  updateMapInputSchema,
  updateMapObjectInputSchema,
} from '@epiquest/shared';
import { Router, type ErrorRequestHandler, type Request } from 'express';
import { z } from 'zod';
import { HttpError, validationError } from '../../http/http-error.ts';
import { currentUserId } from '../auth/auth.middleware.ts';
import { campaignHttpError, campaignIdParam } from '../campaigns/campaigns.http.ts';
import { MapAssetNotFoundError, MapNotFoundError, MapObjectNotFoundError } from './maps.errors.ts';
import type { MapsService } from './maps.service.ts';
import type { GameMap, MapLayer, MapObject } from './maps.types.ts';

const idSchema = z.uuid();

function mapIdParam(req: Request): string {
  const mapId = idSchema.safeParse(req.params.mapId);
  if (!mapId.success) {
    throw new MapNotFoundError();
  }
  return mapId.data;
}

function objectIdParam(req: Request): string {
  const objectId = idSchema.safeParse(req.params.objectId);
  if (!objectId.success) {
    throw new MapObjectNotFoundError();
  }
  return objectId.data;
}

function toMapSummaryDto({
  id,
  name,
  gridType,
  widthCells,
  heightCells,
  active,
  updatedAt,
}: GameMap) {
  return { id, name, gridType, widthCells, heightCells, active, updatedAt };
}

function toLayerDto({ id, kind, sortOrder }: MapLayer) {
  return { id, kind, sortOrder };
}

function toObjectDto({ mapId: _mapId, layerId: _layerId, ...object }: MapObject) {
  return object;
}

function mapHttpError(error: unknown): unknown {
  if (error instanceof MapNotFoundError) {
    return new HttpError(404, 'maps.notFound', 'Map not found', { cause: error });
  }
  if (error instanceof MapObjectNotFoundError) {
    return new HttpError(404, 'maps.objectNotFound', 'Map object not found', { cause: error });
  }
  if (error instanceof MapAssetNotFoundError) {
    return new HttpError(400, 'maps.assetNotFound', 'Image not found in this campaign', {
      cause: error,
    });
  }
  return campaignHttpError(error);
}

const translateErrors: ErrorRequestHandler = (error, _req, _res, next) => {
  next(mapHttpError(error));
};

export function mapsRoutes(mapsService: MapsService) {
  const router = Router({ mergeParams: true });

  router.get('/', async (req, res) => {
    const maps = await mapsService.list(campaignIdParam(req), currentUserId(res));
    res.json(maps.map(toMapSummaryDto));
  });

  router.post('/', async (req, res) => {
    const campaignId = campaignIdParam(req);
    const input = createMapInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'maps.invalidInput');
    }
    const map = await mapsService.create(campaignId, currentUserId(res), input.data);
    res.status(201).json(map);
  });

  router.get('/:mapId', async (req, res) => {
    const { map, layers, objects } = await mapsService.get(
      campaignIdParam(req),
      mapIdParam(req),
      currentUserId(res),
    );
    res.json({ map, layers: layers.map(toLayerDto), objects: objects.map(toObjectDto) });
  });

  router.patch('/:mapId', async (req, res) => {
    const campaignId = campaignIdParam(req);
    const mapId = mapIdParam(req);
    const input = updateMapInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'maps.invalidInput');
    }
    const map = await mapsService.update(campaignId, mapId, currentUserId(res), input.data);
    res.json(map);
  });

  router.put('/:mapId/active', async (req, res) => {
    await mapsService.setActive(campaignIdParam(req), mapIdParam(req), currentUserId(res), true);
    res.status(204).end();
  });

  router.delete('/:mapId/active', async (req, res) => {
    await mapsService.setActive(campaignIdParam(req), mapIdParam(req), currentUserId(res), false);
    res.status(204).end();
  });

  router.post('/:mapId/objects', async (req, res) => {
    const campaignId = campaignIdParam(req);
    const mapId = mapIdParam(req);
    const input = createMapObjectInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'maps.invalidInput');
    }
    const object = await mapsService.createObject(
      campaignId,
      mapId,
      currentUserId(res),
      input.data,
    );
    res.status(201).json(toObjectDto(object));
  });

  router.patch('/:mapId/objects/:objectId', async (req, res) => {
    const campaignId = campaignIdParam(req);
    const mapId = mapIdParam(req);
    const objectId = objectIdParam(req);
    const input = updateMapObjectInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'maps.invalidInput');
    }
    const object = await mapsService.updateObject(
      campaignId,
      mapId,
      objectId,
      currentUserId(res),
      input.data,
    );
    res.json(toObjectDto(object));
  });

  router.delete('/:mapId/objects/:objectId', async (req, res) => {
    await mapsService.deleteObject(
      campaignIdParam(req),
      mapIdParam(req),
      objectIdParam(req),
      currentUserId(res),
    );
    res.status(204).end();
  });

  router.use(translateErrors);

  return router;
}
