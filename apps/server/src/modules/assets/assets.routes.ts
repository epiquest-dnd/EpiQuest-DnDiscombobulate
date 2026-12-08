import { ASSET_MAX_BYTES, ASSET_MIME_TYPES, importAssetQuerySchema } from '@epiquest/shared';
import express, { Router, type ErrorRequestHandler, type Request } from 'express';
import { z } from 'zod';
import { HttpError, validationError } from '../../http/http-error.ts';
import { currentUserId } from '../auth/auth.middleware.ts';
import { campaignHttpError, campaignIdParam } from '../campaigns/campaigns.http.ts';
import { AssetNotFoundError, ImageTooLargeError, UnsupportedImageError } from './assets.errors.ts';
import type { AssetsService } from './assets.service.ts';
import type { Asset } from './assets.types.ts';

const idSchema = z.uuid();

function assetIdParam(req: Request): string {
  const assetId = idSchema.safeParse(req.params.assetId);
  if (!assetId.success) {
    throw new AssetNotFoundError();
  }
  return assetId.data;
}

function toAssetDto({ campaignId: _campaignId, sha256: _sha256, ...asset }: Asset) {
  return asset;
}

function assetHttpError(error: unknown): unknown {
  if (error instanceof AssetNotFoundError) {
    return new HttpError(404, 'assets.notFound', 'Asset not found', { cause: error });
  }
  if (error instanceof UnsupportedImageError) {
    return new HttpError(415, 'assets.unsupportedImage', 'PNG, JPEG or WebP image expected', {
      cause: error,
    });
  }
  if (error instanceof ImageTooLargeError) {
    return new HttpError(413, 'assets.tooLarge', 'Image too large', { cause: error });
  }
  return campaignHttpError(error);
}

const translateErrors: ErrorRequestHandler = (error, _req, _res, next) => {
  next(assetHttpError(error));
};

const readImage = express.raw({ type: [...ASSET_MIME_TYPES], limit: ASSET_MAX_BYTES });

export function assetsRoutes(assetsService: AssetsService) {
  const router = Router({ mergeParams: true });

  router.get('/', async (req, res) => {
    const assets = await assetsService.list(campaignIdParam(req), currentUserId(res));
    res.json(assets.map(toAssetDto));
  });

  router.post('/', readImage, async (req, res) => {
    const campaignId = campaignIdParam(req);
    const query = importAssetQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw validationError(query.error, 'assets.invalidInput');
    }
    if (!Buffer.isBuffer(req.body)) {
      throw new UnsupportedImageError();
    }
    const asset = await assetsService.import(campaignId, currentUserId(res), {
      bytes: req.body,
      credit: query.data.credit,
    });
    res.status(201).json(toAssetDto(asset));
  });

  router.get('/:assetId', async (req, res) => {
    const { asset, bytes } = await assetsService.open(
      campaignIdParam(req),
      assetIdParam(req),
      currentUserId(res),
    );
    res
      .type(asset.mimeType)
      .set({
        'Cache-Control': 'private, max-age=3600',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(Buffer.from(bytes));
  });

  router.delete('/:assetId', async (req, res) => {
    await assetsService.delete(campaignIdParam(req), assetIdParam(req), currentUserId(res));
    res.status(204).end();
  });

  router.use(translateErrors);

  return router;
}
