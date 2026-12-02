import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { apiErrorSchema } from '@epiquest/shared';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createLogger } from '../logger.ts';
import { handleError, notFound, requestLogger } from './errors.ts';
import { HttpError, validationError } from './http-error.ts';

// Format unique des erreurs et journal des requêtes (issue #25), sur une petite application
// qui reprend le montage de app.ts : journal, express.json(), routes, 404, gestionnaire d'erreurs.

type LogLine = Record<string, unknown> & { level: number; msg: string };
const lines: LogLine[] = [];
const logger = createLogger(
  { level: 'info', format: 'json' },
  { write: (line: string) => void lines.push(JSON.parse(line) as LogLine) },
);

const app = express();
app.use(requestLogger(logger));
app.use(express.json());
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});
app.post('/api/echo', (req, res) => {
  const input = z.object({ name: z.string().min(2), age: z.number().int() }).safeParse(req.body);
  if (!input.success) {
    throw validationError(input.error);
  }
  res.json(input.data);
});
app.get('/api/conflict', () => {
  throw new HttpError(409, 'demo.conflict', 'Already done', { params: { id: 7 } });
});
app.get('/api/crash', () => {
  throw new Error('secret internal detail');
});
app.get('/api/crash-async', async () => {
  await Promise.resolve();
  throw new Error('async failure');
});
app.use(notFound);
app.use(handleError);

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  lines.length = 0;
});

async function call(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  return { res, body: (await res.json()) as unknown };
}

const postJson = (body: string, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body,
});

describe('format des erreurs', () => {
  it('renvoie toute erreur au format ApiError, avec le même requestId que l’en-tête', async () => {
    for (const path of ['/api/inconnue', '/api/conflict', '/api/crash']) {
      const { res, body } = await call(path);
      expect(apiErrorSchema.strict().safeParse(body).success, path).toBe(true);
      expect((body as { requestId: string }).requestId).toBe(res.headers.get('x-request-id'));
    }
  });

  it('404 : route inconnue, avec la méthode et le chemin dans le message', async () => {
    const { res, body } = await call('/api/inconnue');
    expect(res.status).toBe(404);
    expect(body).toMatchObject({
      code: 'server.notFound',
      message: 'No route for GET /api/inconnue',
    });
  });

  it('erreur prévue : statut, code et paramètres de la HttpError', async () => {
    const { res, body } = await call('/api/conflict');
    expect(res.status).toBe(409);
    expect(body).toMatchObject({
      code: 'demo.conflict',
      params: { id: 7 },
      message: 'Already done',
    });
  });

  it('requête invalide : une erreur par champ, avec ses limites', async () => {
    const { res, body } = await call(
      '/api/echo',
      postJson(JSON.stringify({ name: 'a', age: 1.5 })),
    );
    expect(res.status).toBe(400);
    expect(body).toMatchObject({
      code: 'request.invalidInput',
      fields: [
        { path: 'name', code: 'too_small', params: { minimum: 2 } },
        { path: 'age', code: 'invalid_type' },
      ],
    });
  });

  it('JSON mal formé : 400 request.malformedJson, pas une 500', async () => {
    const { res, body } = await call('/api/echo', postJson('{"name":'));
    expect(res.status).toBe(400);
    expect(body).toMatchObject({ code: 'request.malformedJson' });
  });

  it('erreur imprévue : 500 sans aucun détail interne dans la réponse', async () => {
    for (const path of ['/api/crash', '/api/crash-async']) {
      const { res, body } = await call(path);
      expect(res.status).toBe(500);
      expect(body).toMatchObject({ code: 'server.internalError' });
      expect(JSON.stringify(body)).not.toMatch(/secret|async failure|at /);
    }
  });
});

describe('identifiant de requête', () => {
  it('reprend un X-Request-Id reçu (proxy, client) quand il est raisonnable', async () => {
    const { res, body } = await call('/api/conflict', { headers: { 'X-Request-Id': 'abc-123' } });
    expect(res.headers.get('x-request-id')).toBe('abc-123');
    expect(body).toMatchObject({ requestId: 'abc-123' });
  });

  it('en génère un autre si l’en-tête reçu est suspect', async () => {
    const { res } = await call('/api/conflict', { headers: { 'X-Request-Id': 'a b<script>' } });
    expect(res.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('journal des requêtes', () => {
  const requestLine = (id: string) =>
    lines.find((line) => (line.req as { id?: string } | undefined)?.id === id);

  it('écrit une ligne par requête : méthode, URL, statut, durée, requestId', async () => {
    const { body } = await call('/api/conflict');
    const line = requestLine((body as { requestId: string }).requestId);
    expect(line).toMatchObject({
      level: 40,
      req: { method: 'GET', url: '/api/conflict' },
      res: { statusCode: 409 },
    });
    expect(line?.msg).toMatch(/^GET \/api\/conflict 409 \d+ ms$/);
  });

  it('écrit une 500 au niveau error, avec la pile de l’erreur', async () => {
    const { body } = await call('/api/crash');
    const line = requestLine((body as { requestId: string }).requestId);
    expect(line).toMatchObject({
      level: 50,
      err: { type: 'Error', message: 'secret internal detail' },
    });
    expect((line?.err as { stack: string }).stack).toContain('errors.test.ts');
  });

  it('n’écrit ni en-têtes ni corps de requête (secrets, données personnelles)', async () => {
    await call(
      '/api/echo',
      postJson(JSON.stringify({ name: 'a', password: 'hunter2' }), {
        Authorization: 'Bearer secret-token',
        Cookie: 'session=secret-cookie',
      }),
    );
    expect(JSON.stringify(lines)).not.toMatch(/hunter2|secret-token|secret-cookie/);
  });

  it('ignore le healthcheck, appelé toutes les 30 s', async () => {
    await call('/api/health');
    expect(lines).toEqual([]);
  });
});
