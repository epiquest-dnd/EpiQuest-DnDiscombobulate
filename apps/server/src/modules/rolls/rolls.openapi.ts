import { rollInputSchema, rollResultSchema } from '@epiquest/shared';
import type { ZodOpenApiPathsObject } from 'zod-openapi';
import { errorResponse, requiresSession } from '../../http/openapi.ts';

export const rollsPaths: ZodOpenApiPathsObject = {
  '/': {
    post: {
      tags: ['rolls'],
      summary: 'Lancer des dés',
      description:
        'Lance une expression (docs/technique/des.md) avec le générateur sûr du serveur et renvoie chaque dé : faces, relances, dés gardés ou écartés. Le jet n’est pas encore enregistré.',
      security: requiresSession,
      requestBody: { content: { 'application/json': { schema: rollInputSchema } } },
      responses: {
        '200': {
          description: 'Résultat détaillé.',
          content: { 'application/json': { schema: rollResultSchema } },
        },
        '400': errorResponse(
          '`rolls.invalidInput`, ou `rolls.invalidExpression` : `fields[0]` donne le code `dice.*`, la position (`index`, `length`) et une `suggestion` éventuelle.',
        ),
        '401': errorResponse('`auth.unauthenticated`.'),
      },
    },
  },
};
