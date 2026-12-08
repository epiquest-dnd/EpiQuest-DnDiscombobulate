import { createDb } from './db/client.ts';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { DiskFileStore } from './modules/assets/file-store.ts';
import { createLogger, loggerConfigFromEnv } from './logger.ts';

const logger = createLogger(loggerConfigFromEnv());
const config = loadConfig();
const { db } = createDb(config.databaseUrl);

// Une erreur hors requête ne doit jamais passer inaperçue.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});

createApp({
  db,
  webDir: config.webDir,
  secureCookies: config.secureCookies,
  logger,
  fileStore: new DiskFileStore(config.uploadsDir),
}).listen(config.port, () => {
  logger.info(`EpiQuest server listening on http://localhost:${config.port}`);
});
