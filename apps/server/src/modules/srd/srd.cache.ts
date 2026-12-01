import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Cache versionné des réponses brutes d'Open5e (ADR-0006).
// Écrit par `npm run srd:fetch`, lu par `npm run srd:import` : l'import ne rappelle jamais l'API.
//
//   apps/server/srd/open5e-v2/srd-2024/
//   ├── manifest.json     source, date de l'appel, nombre d'entrées et empreinte de chaque fichier
//   ├── spells.json       réponses brutes, triées par clé
//   └── …

export const SOURCE = 'open5e-v2';
export const DOCUMENT_KEY = 'srd-2024';
export const API_BASE = 'https://api.open5e.com/v2';

export const DEFAULT_CACHE_DIR = fileURLToPath(
  new URL(`../../../srd/${SOURCE}/${DOCUMENT_KEY}`, import.meta.url),
);

// Ressources Open5e téléchargées. `filtered: false` : pas de filtre de document côté API ;
// c'est le cas des états, rangés par Open5e dans le document `core` (ADR-0006).
export const RESOURCES = [
  { name: 'species', filtered: true },
  { name: 'classes', filtered: true },
  { name: 'backgrounds', filtered: true },
  { name: 'feats', filtered: true },
  { name: 'spells', filtered: true },
  { name: 'items', filtered: true },
  { name: 'magicitems', filtered: true },
  { name: 'weapons', filtered: true },
  { name: 'armor', filtered: true },
  { name: 'creatures', filtered: true },
  { name: 'conditions', filtered: false },
] as const;

export type ResourceName = (typeof RESOURCES)[number]['name'];

export type RawEntry = { key: string } & Record<string, unknown>;

export type ResourceFile = {
  resource: ResourceName;
  url: string;
  fetchedAt: string;
  results: RawEntry[];
};

export type Manifest = {
  source: typeof SOURCE;
  documentKey: typeof DOCUMENT_KEY;
  apiBase: string;
  fetchedAt: string;
  resources: Record<ResourceName, { count: number; sha256: string }>;
};

export type SrdCache = {
  manifest: Manifest;
  /** Empreinte de tout le cache : celle du manifeste, qui contient l'empreinte de chaque fichier. */
  hash: string;
  resources: Record<ResourceName, RawEntry[]>;
};

// Seul le SRD 5.2 entre dans le cache : Open5e ignore le filtre `document__key` sur certaines
// ressources (items, magicitems, weapons) et renvoie aussi le SRD 2014 et des livres tiers sous
// d'autres licences (ADR-0006). Les états sont rangés dans le document `core`, avec une
// description par système de jeu : on ne garde que celle du SRD 5.2.
export function keepSrd(resource: ResourceName, entries: RawEntry[]): RawEntry[] {
  if (resource === 'conditions') {
    return entries.flatMap((entry) => {
      if (documentKey(entry) !== 'core' || !Array.isArray(entry.descriptions)) {
        return [];
      }
      const descriptions = (entry.descriptions as { document?: unknown }[]).filter(
        (d) => d.document === DOCUMENT_KEY,
      );
      return descriptions.length === 1 ? [{ ...entry, descriptions }] : [];
    });
  }
  return entries.filter((entry) => documentKey(entry) === DOCUMENT_KEY);
}

export function documentKey(entry: RawEntry) {
  const document = entry.document as { key?: unknown } | string | undefined;
  return typeof document === 'string' ? document : document?.key;
}

export function sha256(text: string) {
  return createHash('sha256').update(text).digest('hex');
}

// JSON stable : mêmes données → mêmes octets → même empreinte, et des diffs lisibles dans Git.
export function stableJson(value: unknown) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export async function writeCache(dir: string, files: ResourceFile[], fetchedAt: string) {
  await mkdir(dir, { recursive: true });
  const resources = {} as Manifest['resources'];
  for (const file of files) {
    const text = stableJson(file);
    await writeFile(join(dir, `${file.resource}.json`), text);
    resources[file.resource] = { count: file.results.length, sha256: sha256(text) };
  }
  const manifest: Manifest = {
    source: SOURCE,
    documentKey: DOCUMENT_KEY,
    apiBase: API_BASE,
    fetchedAt,
    resources,
  };
  await writeFile(join(dir, 'manifest.json'), stableJson(manifest));
  return manifest;
}

// Relit le cache et vérifie chaque fichier contre l'empreinte du manifeste :
// un fichier modifié à la main ou tronqué fait échouer l'import.
export async function readCache(dir: string = DEFAULT_CACHE_DIR): Promise<SrdCache> {
  const manifestText = await readFile(join(dir, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestText) as Manifest;
  if (manifest.source !== SOURCE || manifest.documentKey !== DOCUMENT_KEY) {
    throw new Error(`Unexpected cache: ${manifest.source}/${manifest.documentKey}`);
  }
  const resources = {} as SrdCache['resources'];
  for (const { name } of RESOURCES) {
    const expected = manifest.resources[name];
    if (!expected) {
      throw new Error(`Resource ${name} missing from manifest.json`);
    }
    const text = await readFile(join(dir, `${name}.json`), 'utf8');
    if (sha256(text) !== expected.sha256) {
      throw new Error(`${name}.json does not match manifest.json (edited or truncated?)`);
    }
    const file = JSON.parse(text) as ResourceFile;
    if (file.results.length !== expected.count) {
      throw new Error(
        `${name}.json: ${file.results.length} entries, manifest says ${expected.count}`,
      );
    }
    resources[name] = file.results;
  }
  return { manifest, hash: sha256(manifestText), resources };
}
