import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { createDb } from '../apps/server/src/db/client.ts';
import { readCache } from '../apps/server/src/modules/srd/srd.cache.ts';
import { importSrd } from '../apps/server/src/modules/srd/srd.import.ts';
import { e2eDatabaseUrl } from './env.ts';

const migrationsFolder = fileURLToPath(new URL('../apps/server/drizzle', import.meta.url));

export default async function globalSetup() {
  const url = e2eDatabaseUrl();
  await createDatabaseIfMissing(url);

  const pool = new pg.Pool({ connectionString: url });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder });
    const { rows } = await pool.query<{ name: string }>(`
      SELECT format('%I.%I', schemaname, tablename) AS name
      FROM pg_tables
      WHERE schemaname IN ('game', 'rules')
    `);
    if (rows.length > 0) {
      await pool.query(
        `TRUNCATE ${rows.map((row) => row.name).join(', ')} RESTART IDENTITY CASCADE`,
      );
    }
  } finally {
    await pool.end();
  }

  // La fiche de personnage a besoin des données de règles.
  const { db, close } = createDb(url);
  try {
    await importSrd(db, await readCache());
  } finally {
    await close();
  }
}

async function createDatabaseIfMissing(url: string) {
  const name = new URL(url).pathname.slice(1);
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`Invalid end-to-end database name: ${name}`);
  }
  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
  } catch (error) {
    throw new Error('Cannot reach PostgreSQL: run `npm run db:up` first', { cause: error });
  }
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${name}"`);
    }
  } finally {
    await client.end();
  }
}
