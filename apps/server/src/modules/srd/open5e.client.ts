import { API_BASE, DOCUMENT_KEY, type RawEntry, type ResourceName } from './srd.cache.ts';

// Client de l'API v2 d'Open5e, utilisé seulement par `npm run srd:fetch` (ADR-0006).
// L'API est lente (jusqu'à plus d'une minute par page) : délai long et nouvelles tentatives.

const PAGE_SIZE = 100;
const TIMEOUT_MS = 180_000;
const ATTEMPTS = 4;

type Page = { count: number; next: string | null; results: RawEntry[] };

export type FetchOptions = {
  log?: (message: string) => void;
  fetchImpl?: typeof fetch;
};

export function firstPageUrl(resource: ResourceName, filtered: boolean) {
  const url = new URL(`${API_BASE}/${resource}/`);
  if (filtered) {
    url.searchParams.set('document__key', DOCUMENT_KEY);
  }
  url.searchParams.set('limit', String(PAGE_SIZE));
  url.searchParams.set('format', 'json');
  return url.toString();
}

// Toutes les pages d'une ressource, triées par clé pour un cache stable.
export async function fetchResource(
  resource: ResourceName,
  filtered: boolean,
  { log = () => {}, fetchImpl = fetch }: FetchOptions = {},
) {
  const url = firstPageUrl(resource, filtered);
  const results: RawEntry[] = [];
  let next: string | null = url;
  let expected = 0;
  while (next) {
    const page = await getPage(next, fetchImpl, log);
    expected = page.count;
    results.push(...page.results);
    log(`${resource}: ${results.length}/${expected}`);
    next = page.next;
  }
  if (results.length !== expected) {
    throw new Error(`${resource}: received ${results.length} entries, API announced ${expected}`);
  }
  results.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { url, results };
}

async function getPage(url: string, fetchImpl: typeof fetch, log: (m: string) => void) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return (await response.json()) as Page;
    } catch (err) {
      if (attempt >= ATTEMPTS) {
        throw new Error(`GET ${url} failed after ${attempt} attempts`, { cause: err });
      }
      const delay = 5_000 * attempt;
      log(`GET ${url} failed (${String(err)}), retrying in ${delay / 1000} s`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
