// Applique les migrations SQL de drizzle/ sur la base de DATABASE_URL.
// Lancé par le déploiement continu avant de redémarrer le serveur (docs/technique/exploitation.md §5) :
// l'image de production n'embarque pas drizzle-kit, seulement drizzle-orm.
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadConfig } from '../config.ts';
import { createLogger, loggerConfigFromEnv } from '../logger.ts';
import { createDb } from './client.ts';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

const logger = createLogger(loggerConfigFromEnv());
const { db, close } = createDb(loadConfig().databaseUrl);
try {
  await migrate(db, { migrationsFolder });
  logger.info('Migrations applied');
} finally {
  await close();
}
