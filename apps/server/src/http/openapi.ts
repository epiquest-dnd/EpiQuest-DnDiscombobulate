import type { RequestHandler, Router } from 'express';
import { apiErrorSchema } from '@epiquest/shared';
import {
  createDocument,
  type ZodOpenApiPathsObject,
  type ZodOpenApiResponseObject,
} from 'zod-openapi';
import { SESSION_COOKIE } from '../modules/auth/auth.middleware.ts';

export type ApiModule = {
  prefix: string;
  middlewares?: RequestHandler[];
  router: Router;
  paths: ZodOpenApiPathsObject;
};

export const requiresSession: Record<string, string[]>[] = [
  { sessionCookie: [] },
  { bearerAuth: [] },
];

export function errorResponse(description: string): ZodOpenApiResponseObject {
  return { description, content: { 'application/json': { schema: apiErrorSchema } } };
}

export function fullPath(prefix: string, path: string) {
  return (path === '/' ? prefix : `${prefix}${path}`).replace(/:(\w+)/g, '{$1}');
}

export function createOpenApiDocument(modules: ApiModule[]) {
  const paths: ZodOpenApiPathsObject = {};
  for (const { prefix, paths: modulePaths } of modules) {
    for (const [path, item] of Object.entries(modulePaths)) {
      paths[fullPath(prefix, path)] = item;
    }
  }

  return createDocument({
    openapi: '3.1.0',
    info: {
      title: 'EpiQuest API',
      version: '0.1.0',
      description:
        'Toutes les erreurs renvoient un `ApiError` : un `code` à traduire côté client (ADR-0004), un `message` en anglais pour les développeurs, le `requestId` (aussi dans l’en-tête `X-Request-Id` et les journaux du serveur) et, pour une requête invalide, les erreurs par champ (`fields`). Erreurs communes : `server.notFound` (404), `request.malformedJson` (400), `request.tooLarge` (413), `server.internalError` (500).',
    },
    paths,
    components: {
      securitySchemes: {
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: SESSION_COOKIE,
          description: 'Web : cookie HttpOnly posé par `register` et `login`.',
        },
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Mobile : le même jeton, dans l’en-tête `Authorization`.',
        },
      },
    },
  });
}
