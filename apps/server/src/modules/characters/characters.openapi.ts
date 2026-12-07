import { characterComputationSchema, characterDraftSchema } from '@epiquest/shared';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, requiresSession } from '../../http/openapi.ts';

export const charactersPaths: ZodOpenApiPathsObject = {
  '/compute': {
    post: {
      tags: ['characters'],
      summary: 'Calculer la fiche d’un brouillon de personnage',
      description:
        'Moteur de règles (docs/technique/moteur-de-regles.md). Reçoit le brouillon complet (les choix du joueur) et renvoie la fiche calculée, les problèmes champ par champ (codes `character.*` à traduire, avec un message anglais) et les choix encore possibles. Rien n’est enregistré. Le même point sert au web et au mobile. En-tête `Server-Timing` : temps de chargement des règles (`rules`) et de calcul (`engine`).',
      security: requiresSession,
      requestBody: { content: { 'application/json': { schema: characterDraftSchema } } },
      responses: {
        '200': {
          description:
            'Calcul fait. `sheet` vaut `null` s’il manque une classe au niveau 1 ou une caractéristique ; `issues` dit quoi corriger.',
          content: { 'application/json': { schema: characterComputationSchema } },
        },
        '400': errorResponse(
          '`characters.invalidDraft` : brouillon mal formé (types, bornes), avec les erreurs par champ.',
        ),
        '401': errorResponse('`auth.unauthenticated`.'),
        '503': errorResponse('`rules.unavailable` : les données du SRD ne sont pas importées.'),
      },
    },
  },
};
