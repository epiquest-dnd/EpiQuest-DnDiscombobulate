// `npm run srd:import` : importe le SRD 5.2 depuis le cache versionné dans la base de DATABASE_URL.
// Rejouable à volonté : seules les entrées qui ont changé sont réécrites (ADR-0006).
// Lancé aussi à chaque déploiement, après les migrations (deploy/deploy.sh).
import { createDb } from '../../../db/client.ts';
import { loadConfig } from '../../../config.ts';
import { createLogger, loggerConfigFromEnv } from '../../../logger.ts';
import { readCache } from '../srd.cache.ts';
import { importSrd } from '../srd.import.ts';

const logger = createLogger(loggerConfigFromEnv()).child({ task: 'srd:import' });
const log = (message: string) => logger.info(message);

const cache = await readCache();
log(
  `Cache ${cache.manifest.source}/${cache.manifest.documentKey}, fetched ${cache.manifest.fetchedAt}`,
);

const { db, close } = createDb(loadConfig().databaseUrl);
try {
  const { importId, counts } = await importSrd(db, cache, {
    log,
    warn: (message) => logger.warn(message),
  });
  const changed = Object.values(counts).reduce((n, c) => n + c.created + c.updated, 0);
  log(`Import ${importId} succeeded: ${changed} entries created or updated`);
} finally {
  await close();
}
