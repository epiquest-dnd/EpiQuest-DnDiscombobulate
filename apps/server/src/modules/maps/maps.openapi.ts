import {
  createMapInputSchema,
  createMapObjectInputSchema,
  mapDetailSchema,
  mapObjectSchema,
  mapSchema,
  mapSummarySchema,
  updateMapInputSchema,
  updateMapObjectInputSchema,
} from '@epiquest/shared';
import { z } from 'zod';
import type { ZodOpenApiOperationObject, ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, requiresSession } from '../../http/openapi.ts';

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });

const campaignId = z.uuid().meta({ description: 'Identifiant de la campagne.' });
const mapId = z.uuid().meta({ description: 'Identifiant de la carte.' });
const objectId = z.uuid().meta({ description: 'Identifiant de l’objet de décor.' });

const campaignParams = { path: z.object({ campaignId }) };
const mapParams = { path: z.object({ campaignId, mapId }) };
const objectParams = { path: z.object({ campaignId, mapId, objectId }) };

const unauthenticated = errorResponse('`auth.unauthenticated`.');
const campaignNotFound = errorResponse(
  '`campaigns.notFound` : campagne inconnue, identifiant invalide ou utilisateur non membre, sans distinction.',
);
const mapNotFound = errorResponse(
  '`campaigns.notFound` comme ci-dessus, ou `maps.notFound` : carte inconnue, d’une autre campagne, ou inactive pour un joueur.',
);
const objectNotFound = errorResponse(
  '`campaigns.notFound`, `maps.notFound`, ou `maps.objectNotFound` : objet inconnu ou d’une autre carte.',
);
const gameMasterOnly = errorResponse('`campaigns.gameMasterOnly` : réservé au MJ de la campagne.');
const invalidInput = errorResponse('`maps.invalidInput`, avec les erreurs par champ.');
const invalidInputOrAsset = errorResponse(
  '`maps.invalidInput`, avec les erreurs par champ, ou `maps.assetNotFound` : l’image demandée n’existe pas dans cette campagne.',
);

function operation(
  summary: string,
  responses: ZodOpenApiOperationObject['responses'],
  extra: Partial<ZodOpenApiOperationObject>,
): ZodOpenApiOperationObject {
  return {
    tags: ['maps'],
    summary,
    security: requiresSession,
    ...extra,
    responses: { ...responses, '401': unauthenticated },
  };
}

export const mapsPaths: ZodOpenApiPathsObject = {
  '/': {
    get: operation(
      'Lister les cartes',
      {
        '200': {
          description:
            'Le MJ reçoit toutes les cartes de la campagne ; un joueur, seulement les cartes actives.',
          ...json(z.array(mapSummarySchema)),
        },
        '404': campaignNotFound,
      },
      { requestParams: campaignParams },
    ),
    post: operation(
      'Créer une carte',
      {
        '201': {
          description: 'Carte créée, inactive, avec ses quatre calques.',
          ...json(mapSchema),
        },
        '400': invalidInput,
        '403': gameMasterOnly,
        '404': campaignNotFound,
      },
      { requestParams: campaignParams, requestBody: json(createMapInputSchema) },
    ),
  },
  '/{mapId}': {
    get: operation(
      'Lire une carte avec ses calques et ses objets',
      {
        '200': {
          description:
            'Un joueur ne reçoit ni le calque `gm` ni ses objets, et seulement une carte active.',
          ...json(mapDetailSchema),
        },
        '404': mapNotFound,
      },
      { requestParams: mapParams },
    ),
    patch: operation(
      'Modifier une carte',
      {
        '200': { description: 'Carte modifiée.', ...json(mapSchema) },
        '400': invalidInputOrAsset,
        '403': gameMasterOnly,
        '404': mapNotFound,
      },
      { requestParams: mapParams, requestBody: json(updateMapInputSchema) },
    ),
  },
  '/{mapId}/active': {
    put: operation(
      'Montrer la carte aux joueurs',
      {
        '204': { description: 'La carte est active. Plusieurs cartes peuvent l’être à la fois.' },
        '403': gameMasterOnly,
        '404': mapNotFound,
      },
      { requestParams: mapParams },
    ),
    delete: operation(
      'Cacher la carte aux joueurs',
      {
        '204': { description: 'La carte n’est plus visible des joueurs.' },
        '403': gameMasterOnly,
        '404': mapNotFound,
      },
      { requestParams: mapParams },
    ),
  },
  '/{mapId}/objects': {
    post: operation(
      'Ajouter un objet de décor',
      {
        '201': { description: 'Objet créé sur le calque demandé.', ...json(mapObjectSchema) },
        '400': invalidInputOrAsset,
        '403': gameMasterOnly,
        '404': mapNotFound,
      },
      { requestParams: mapParams, requestBody: json(createMapObjectInputSchema) },
    ),
  },
  '/{mapId}/objects/{objectId}': {
    patch: operation(
      'Modifier un objet de décor',
      {
        '200': { description: 'Objet modifié.', ...json(mapObjectSchema) },
        '400': invalidInputOrAsset,
        '403': gameMasterOnly,
        '404': objectNotFound,
      },
      { requestParams: objectParams, requestBody: json(updateMapObjectInputSchema) },
    ),
    delete: operation(
      'Supprimer un objet de décor',
      {
        '204': { description: 'Objet supprimé.' },
        '403': gameMasterOnly,
        '404': objectNotFound,
      },
      { requestParams: objectParams },
    ),
  },
};
