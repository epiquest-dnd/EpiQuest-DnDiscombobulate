// `npm run srd:fetch` : télécharge le SRD 5.2 depuis Open5e et remplace le cache versionné.
// À lancer à la main pour mettre à jour les données, puis committer le cache (ADR-0006).
// L'import (`npm run srd:import`) n'utilise que ce cache.
import { createLogger, loggerConfigFromEnv } from '../../../logger.ts';
import { fetchResource } from '../open5e.client.ts';
import {
  DEFAULT_CACHE_DIR,
  RESOURCES,
  keepSrd,
  writeCache,
  type ResourceFile,
} from '../srd.cache.ts';

const fetchedAt = new Date().toISOString();
const logger = createLogger(loggerConfigFromEnv()).child({ task: 'srd:fetch' });
const log = (message: string) => logger.info(message);

// Deux ressources à la fois : l'API est lente, inutile de la surcharger.
const queue = [...RESOURCES];
const files: ResourceFile[] = [];
async function worker() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { url, results } = await fetchResource(next.name, next.filtered, { log });
    const kept = keepSrd(next.name, results);
    log(`${next.name}: ${kept.length} kept out of ${results.length} (srd-2024 only)`);
    files.push({ resource: next.name, url, fetchedAt, results: kept });
  }
}
await Promise.all([worker(), worker()]);

files.sort((a, b) => a.resource.localeCompare(b.resource));
const manifest = await writeCache(DEFAULT_CACHE_DIR, files, fetchedAt);
for (const [name, { count }] of Object.entries(manifest.resources)) {
  log(`${name}: ${count}`);
}
log(`Cache written to ${DEFAULT_CACHE_DIR}`);
