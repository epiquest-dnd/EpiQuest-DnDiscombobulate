// `npm run bench:characters` : mesure le temps de réponse de POST /api/characters/compute
// (issue #29), de bout en bout en HTTP, sur la base de DATABASE_URL (SRD importé).
// Crée un utilisateur de mesure le temps du test, puis le supprime.
import type { AddressInfo } from 'node:net';
import { performance } from 'node:perf_hooks';
import { eq } from 'drizzle-orm';
import { v7 } from 'uuid';
import { createApp } from '../../../app.ts';
import { loadConfig } from '../../../config.ts';
import { createDb } from '../../../db/client.ts';
import { app_user } from '../../../db/schema/index.ts';
import { referenceCharacters } from '../../../test/reference-characters.ts';

const REQUESTS = Number(process.env.BENCH_REQUESTS ?? 400);
const { db, close } = createDb(loadConfig().databaseUrl);
const server = createApp({ db }).listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
const email = `bench-${v7()}@example.invalid`;

try {
  const registered = await fetch(`${baseUrl}/api/auth/mobile/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'benchmark password', displayName: 'Bench' }),
  });
  const { token } = (await registered.json()) as { token: string };
  const drafts = Object.values(referenceCharacters);

  const call = async (draft: unknown) => {
    const start = performance.now();
    const response = await fetch(`${baseUrl}/api/characters/compute`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(draft),
    });
    await response.json();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return performance.now() - start;
  };

  // Premier appel : les données de règles sont chargées depuis la base puis gardées en mémoire.
  const cold = await call(drafts[0]);
  const times: number[] = [];
  for (let i = 0; i < REQUESTS; i++) {
    times.push(await call(drafts[i % drafts.length]));
  }
  times.sort((a, b) => a - b);
  const at = (p: number) =>
    times[Math.min(times.length - 1, Math.floor((p / 100) * times.length))]!;
  const ms = (value: number) => `${value.toFixed(1)} ms`;
  console.log(`Premier appel (chargement des règles) : ${ms(cold)}`);
  console.log(
    `${REQUESTS} appels : médiane ${ms(at(50))}, p95 ${ms(at(95))}, p99 ${ms(at(99))}, max ${ms(times.at(-1)!)}`,
  );
} finally {
  await db.delete(app_user).where(eq(app_user.email, email));
  server.close();
  await close();
}
