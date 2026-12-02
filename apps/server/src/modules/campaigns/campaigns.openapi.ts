import {
  campaignMemberSchema,
  campaignSchema,
  createCampaignInputSchema,
  invitationSchema,
  joinCampaignInputSchema,
  updateCampaignInputSchema,
  userCampaignSchema,
} from '@epiquest/shared';
import { z } from 'zod';
import type { ZodOpenApiOperationObject, ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, requiresSession } from '../../http/openapi.ts';

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });

const campaignIdParams = {
  path: z.object({
    campaignId: z.uuid().meta({ description: 'Identifiant de la campagne.' }),
  }),
};

const unauthenticated = errorResponse('`auth.unauthenticated`.');
const notFound = errorResponse(
  '`campaigns.notFound` : campagne inconnue, identifiant invalide ou utilisateur non membre, sans distinction.',
);
const gameMasterOnly = errorResponse('`campaigns.gameMasterOnly` : réservé au MJ de la campagne.');
const invalidInput = errorResponse('`campaigns.invalidInput`, avec les erreurs par champ.');

function operation(
  summary: string,
  responses: ZodOpenApiOperationObject['responses'],
  extra: Partial<ZodOpenApiOperationObject> = {},
): ZodOpenApiOperationObject {
  return {
    tags: ['campaigns'],
    summary,
    security: requiresSession,
    ...extra,
    responses: { ...responses, '401': unauthenticated },
  };
}

export const campaignsPaths: ZodOpenApiPathsObject = {
  '/': {
    post: operation(
      'Créer une campagne',
      {
        '201': {
          description: 'Campagne créée ; son créateur en est le MJ.',
          ...json(campaignSchema),
        },
        '400': invalidInput,
      },
      { requestBody: json(createCampaignInputSchema) },
    ),
    get: operation('Lister mes campagnes', {
      '200': {
        description: 'Les campagnes de l’utilisateur avec son rôle, la plus récente d’abord.',
        ...json(z.array(userCampaignSchema)),
      },
    }),
  },
  '/join': {
    post: operation(
      'Rejoindre une campagne avec un code d’invitation',
      {
        '200': {
          description:
            'Campagne rejointe comme joueur. Un membre déjà présent reçoit la campagne sans erreur.',
          ...json(campaignSchema),
        },
        '400': invalidInput,
        '404': errorResponse(
          '`campaigns.invalidInviteCode` : code inconnu, fermé, remplacé ou expiré, sans distinction.',
        ),
      },
      {
        description:
          'Le code est accepté sans tenir compte de la casse, des espaces ni des tirets.',
        requestBody: json(joinCampaignInputSchema),
      },
    ),
  },
  '/{campaignId}': {
    get: operation(
      'Lire une campagne',
      {
        '200': {
          description: 'La campagne et le rôle de l’utilisateur.',
          ...json(userCampaignSchema),
        },
        '404': notFound,
      },
      { requestParams: campaignIdParams },
    ),
    patch: operation(
      'Modifier le nom ou la description',
      {
        '200': { description: 'Campagne modifiée.', ...json(campaignSchema) },
        '400': invalidInput,
        '403': gameMasterOnly,
        '404': notFound,
      },
      { requestParams: campaignIdParams, requestBody: json(updateCampaignInputSchema) },
    ),
  },
  '/{campaignId}/members': {
    get: operation(
      'Lister les membres',
      {
        '200': {
          description: 'Les membres dans l’ordre d’arrivée, MJ compris.',
          ...json(z.array(campaignMemberSchema)),
        },
        '404': notFound,
      },
      { requestParams: campaignIdParams },
    ),
  },
  '/{campaignId}/invitation': {
    post: operation(
      'Générer un code d’invitation',
      {
        '201': {
          description:
            'Nouveau code, valable 7 jours. Il remplace le précédent et n’est renvoyé qu’une fois : le serveur n’en garde que l’empreinte.',
          ...json(invitationSchema),
        },
        '403': gameMasterOnly,
        '404': notFound,
      },
      { requestParams: campaignIdParams },
    ),
    delete: operation(
      'Fermer les invitations',
      {
        '204': { description: 'Le code en cours ne permet plus de rejoindre la campagne.' },
        '403': gameMasterOnly,
        '404': notFound,
      },
      { requestParams: campaignIdParams },
    ),
  },
};
