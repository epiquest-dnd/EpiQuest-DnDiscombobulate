import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { apiErrorSchema, rollResultSchema } from '@epiquest/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.ts';
import { createTestDb, resetDb } from '../../test/db.ts';

const { db, close } = createTestDb();
let server: Server;
let baseUrl: string;
let token: string;

beforeAll(async () => {
  await resetDb(db);
  server = createApp({ db }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
  const response = await fetch(`${baseUrl}/api/auth/mobile/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'ana@example.com',
      password: 'correct horse',
      displayName: 'Ana',
    }),
  });
  ({ token } = (await response.json()) as { token: string });
});

afterAll(async () => {
  server.close();
  await close();
});

function post(
  body: unknown,
  headers: Record<string, string> = { authorization: `Bearer ${token}` },
) {
  return fetch(`${baseUrl}/api/rolls`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

describe('POST /api/rolls', () => {
  it('lance les dés et renvoie le détail', async () => {
    const response = await post({ expression: '1d20adv+5' });
    expect(response.status).toBe(200);
    const result = rollResultSchema.parse(await response.json());
    const [dice, bonus] = result.terms;
    if (dice?.type !== 'dice') throw new Error('expected dice');
    expect(dice.dice).toHaveLength(2);
    expect(bonus).toEqual({ type: 'constant', sign: 1, value: 5 });
    expect(result.total).toBe(Math.max(...dice.dice.map((d) => d.value)) + 5);
  });

  it('ignore un résultat envoyé par le client', async () => {
    const response = await post({ expression: '1d4', total: 999 });
    expect(rollResultSchema.parse(await response.json()).total).toBeLessThanOrEqual(4);
  });

  it('400 avec la position et la suggestion pour une expression invalide', async () => {
    const response = await post({ expression: '2d6++3' });
    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(await response.json())).toMatchObject({
      code: 'rolls.invalidExpression',
      fields: [
        {
          path: 'expression',
          code: 'dice.doubleOperator',
          params: { index: 4, suggestion: '2d6+3' },
        },
      ],
    });
    expect((await post({})).status).toBe(400);
  });

  it('401 sans session', async () => {
    expect((await post({ expression: '1d20' }, {})).status).toBe(401);
  });
});
