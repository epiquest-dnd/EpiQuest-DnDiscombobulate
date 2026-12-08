import { ASSET_MIME_TYPES, assetSchema, importAssetQuerySchema } from '@epiquest/shared';
import { z } from 'zod';
import type { ZodOpenApiOperationObject, ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, requiresSession } from '../../http/openapi.ts';

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const binary = z.string().meta({ format: 'binary' });
const image = {
  content: Object.fromEntries(ASSET_MIME_TYPES.map((type) => [type, { schema: binary }])),
};

const campaignId = z.uuid().meta({ description: 'Identifiant de la campagne.' });
const assetId = z.uuid().meta({ description: 'Identifiant de l’image.' });

const campaignParams = { path: z.object({ campaignId }) };
const assetParams = { path: z.object({ campaignId, assetId }) };

const unauthenticated = errorResponse('`auth.unauthenticated`.');
const campaignNotFound = errorResponse(
  '`campaigns.notFound` : campagne inconnue, identifiant invalide ou utilisateur non membre, sans distinction.',
);
const assetNotFound = errorResponse(
  '`campaigns.notFound` comme ci-dessus, ou `assets.notFound` : image inconnue, d’une autre campagne, ou qu’un joueur ne voit sur aucune carte active.',
);
const gameMasterOnly = errorResponse('`campaigns.gameMasterOnly` : réservé au MJ de la campagne.');

function operation(
  summary: string,
  responses: ZodOpenApiOperationObject['responses'],
  extra: Partial<ZodOpenApiOperationObject>,
): ZodOpenApiOperationObject {
  return {
    tags: ['assets'],
    summary,
    security: requiresSession,
    ...extra,
    responses: { ...responses, '401': unauthenticated },
  };
}

export const assetsPaths: ZodOpenApiPathsObject = {
  '/': {
    get: operation(
      'Lister les images',
      {
        '200': {
          description:
            'Le MJ reçoit toutes les images de la campagne ; un joueur, seulement celles affichées sur une carte active, hors calque MJ.',
          ...json(z.array(assetSchema)),
        },
        '404': campaignNotFound,
      },
      { requestParams: campaignParams },
    ),
    post: operation(
      'Importer une image',
      {
        '201': {
          description:
            'Image importée. Si la campagne a déjà la même image (même contenu), elle est renvoyée telle quelle.',
          ...json(assetSchema),
        },
        '400': errorResponse('`assets.invalidInput` : crédit absent ou trop long.'),
        '403': gameMasterOnly,
        '404': campaignNotFound,
        '413': errorResponse(
          '`request.tooLarge` : plus de 20 Mo ; `assets.tooLarge` : plus de 16 384 px de côté.',
        ),
        '415': errorResponse(
          '`assets.unsupportedImage` : ni PNG, ni JPEG, ni WebP (le contenu fait foi, pas l’en-tête).',
        ),
      },
      {
        description:
          'Le corps de la requête est l’image elle-même, avec son type dans `Content-Type`. Le crédit (auteur et licence) est obligatoire.',
        requestParams: { ...campaignParams, query: importAssetQuerySchema },
        requestBody: { ...image, required: true },
      },
    ),
  },
  '/{assetId}': {
    get: operation(
      'Lire une image',
      {
        '200': { description: 'Le fichier de l’image.', ...image },
        '404': assetNotFound,
      },
      { requestParams: assetParams },
    ),
    delete: operation(
      'Supprimer une image',
      {
        '204': {
          description:
            'Image supprimée. Les cartes et les objets qui l’utilisaient la perdent ; le fichier est effacé quand plus aucune campagne ne l’utilise.',
        },
        '403': gameMasterOnly,
        '404': assetNotFound,
      },
      { requestParams: assetParams },
    ),
  },
};
