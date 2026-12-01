import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export function e2eDatabaseUrl(): string {
  if (process.env.E2E_DATABASE_URL) {
    return process.env.E2E_DATABASE_URL;
  }
  const base = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!base) {
    throw new Error('Set E2E_DATABASE_URL, TEST_DATABASE_URL or DATABASE_URL (see .env.example)');
  }
  const url = new URL(base);
  url.pathname = '/epiquest_e2e';
  return url.toString();
}
