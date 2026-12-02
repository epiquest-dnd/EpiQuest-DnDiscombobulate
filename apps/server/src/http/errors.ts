import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@epiquest/shared';
import { pinoHttp } from 'pino-http';
import { serializeError, withoutSqlParams, type Logger } from '../logger.ts';
import { HttpError } from './http-error.ts';

// Journal des requêtes et format unique des erreurs de l'API (issue #25).
// Toute erreur, prévue (HttpError) ou non, sort au format ApiError, avec l'identifiant de la
// requête : le même que dans l'en-tête X-Request-Id et dans la ligne du journal.

// Identifiant reçu d'un proxy ou d'un client : gardé s'il est raisonnable, sinon remplacé.
const REQUEST_ID = /^[\w.-]{1,64}$/;

export function requestLogger(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    genReqId: (req, res) => {
      const header = req.headers['x-request-id'];
      const id = typeof header === 'string' && REQUEST_ID.test(header) ? header : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    // Les fichiers du site et le healthcheck (toutes les 30 s) noieraient le journal.
    autoLogging: {
      ignore: (req) => !req.url?.startsWith('/api/') || req.url === '/api/health',
    },
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    customSuccessMessage: (req, res, responseTime) =>
      `${req.method} ${req.url} ${res.statusCode} ${Math.round(responseTime)} ms`,
    customErrorMessage: (req, res, err) =>
      `${req.method} ${req.url} ${res.statusCode}: ${withoutSqlParams(err.message)}`,
    // Ni en-têtes ni corps : rien de personnel ou de secret dans le journal des requêtes.
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url,
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      err: serializeError,
    },
  });
}

export const notFound: RequestHandler = (req) => {
  throw new HttpError(404, 'server.notFound', `No route for ${req.method} ${req.path}`);
};

export const handleError: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const error = toHttpError(err);
  if (error.status >= 500) {
    // pino-http écrit la ligne de la requête avec l'erreur et sa pile.
    res.err = err instanceof Error ? err : new Error(String(err));
  }

  const body: ApiErrorBody = {
    code: error.code,
    ...(error.params ? { params: error.params } : {}),
    message: error.message,
    requestId: String(req.id),
    ...(error.fields ? { fields: error.fields } : {}),
  };
  res.status(error.status).json(body);
};

function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) {
    return err;
  }
  // Erreurs de express.json() : corps illisible ou trop gros, la faute vient du client.
  const type = (err as { type?: unknown } | null)?.type;
  if (type === 'entity.parse.failed') {
    return new HttpError(400, 'request.malformedJson', 'The request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return new HttpError(413, 'request.tooLarge', 'The request body is too large');
  }
  // Jamais le détail d'une erreur imprévue dans la réponse : il est dans le journal.
  return new HttpError(
    500,
    'server.internalError',
    'Internal server error: look for this requestId in the server logs',
  );
}
