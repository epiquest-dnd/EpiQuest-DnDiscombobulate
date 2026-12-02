import { eq, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { Db } from '../../db/client.ts';
import {
  background,
  class_spell,
  condition,
  feat,
  import_version,
  item,
  monster,
  rule_class,
  rule_entry,
  rule_text,
  species,
  spell,
  subclass,
} from '../../db/schema/index.ts';
import { DOCUMENT_KEY, SOURCE, sha256, stableJson, type SrdCache } from './srd.cache.ts';
import { mapCache } from './srd.mapping.ts';
import type { ImportCounts, RuleEntry, RuleKind } from './srd.types.ts';

// Import du SRD dans le schéma rules (ADR-0006), depuis le cache uniquement.
//
// Idempotent : chaque entrée convertie a une empreinte (rule_entry.source_hash). Une entrée dont
// l'empreinte n'a pas changé n'est pas réécrite ; relancer l'import sur le même cache ne modifie
// donc que import_version, qui garde une ligne par exécution.
//
// Tout se passe dans une transaction : en cas d'erreur, la base garde l'import précédent.

// Ordre d'écriture : une table est écrite après celles qu'elle référence.
const KIND_ORDER: RuleKind[] = [
  'condition',
  'species',
  'feat',
  'background',
  'class',
  'subclass',
  'spell',
  'item',
  'monster',
];

const LANG = 'en';
const BATCH = 500;

export type ImportResult = { importId: string; counts: ImportCounts };

export async function importSrd(
  db: Db,
  cache: SrdCache,
  {
    log = () => {},
    warn = () => {},
  }: { log?: (message: string) => void; warn?: (message: string) => void } = {},
): Promise<ImportResult> {
  const importId = uuidv7();
  await db.insert(import_version).values({
    id: importId,
    source: SOURCE,
    documentKey: DOCUMENT_KEY,
    cacheHash: cache.hash,
    fetchedAt: new Date(cache.manifest.fetchedAt),
    startedAt: new Date(),
    status: 'running',
  });

  try {
    // Conversion complète avant d'ouvrir la transaction : une donnée invalide n'écrit rien,
    // et l'exécution reste tracée en échec dans import_version.
    const entries = mapCache(cache.resources);
    const counts = await db.transaction(async (tx) => {
      const counts = {} as ImportCounts;
      for (const kind of KIND_ORDER) {
        const ofKind = entries.filter((entry) => entry.kind === kind);
        counts[kind] = await writeKind(tx as unknown as Db, importId, kind, ofKind, warn);
        log(`${kind}: ${JSON.stringify(counts[kind])}`);
      }
      await writeClassSpells(tx as unknown as Db, entries);
      return counts;
    });
    await db
      .update(import_version)
      .set({ status: 'succeeded', finishedAt: new Date(), counts })
      .where(eq(import_version.id, importId));
    return { importId, counts };
  } catch (err) {
    await db
      .update(import_version)
      .set({ status: 'failed', finishedAt: new Date() })
      .where(eq(import_version.id, importId));
    throw err;
  }
}

/** Empreinte d'une entrée convertie : tout ce qui est écrit en base pour elle. */
export function entryHash(entry: RuleEntry) {
  return sha256(stableJson(entry));
}

async function writeKind(
  db: Db,
  importId: string,
  kind: RuleKind,
  entries: RuleEntry[],
  warn: (message: string) => void,
) {
  const existing = new Map<string, string>();
  const rows = await db
    .select({ id: rule_entry.id, sourceHash: rule_entry.sourceHash })
    .from(rule_entry)
    .where(eq(rule_entry.kind, kind));
  for (const row of rows) {
    existing.set(row.id, row.sourceHash);
  }

  const changed: { entry: RuleEntry; hash: string }[] = [];
  let created = 0;
  for (const entry of entries) {
    const hash = entryHash(entry);
    const previous = existing.get(entry.id);
    if (previous === hash) {
      continue;
    }
    if (previous === undefined) {
      created++;
    }
    changed.push({ entry, hash });
  }

  for (let i = 0; i < changed.length; i += BATCH) {
    const batch = changed.slice(i, i + BATCH);
    await db
      .insert(rule_entry)
      .values(batch.map(({ entry, hash }) => ({ id: entry.id, kind, importId, sourceHash: hash })))
      .onConflictDoUpdate({
        target: [rule_entry.kind, rule_entry.id],
        // Une entrée modifiée par l'import repasse en relecture automatique.
        set: { importId, sourceHash: sql`excluded.source_hash`, review: 'auto' },
      });
    await db
      .insert(rule_text)
      .values(
        batch.map(({ entry }) => ({
          kind,
          entryId: entry.id,
          lang: LANG,
          name: entry.text.name,
          description: entry.text.description,
          extra: entry.text.extra,
        })),
      )
      .onConflictDoUpdate({
        target: [rule_text.kind, rule_text.entryId, rule_text.lang],
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          extra: sql`excluded.extra`,
        },
      });
    await writeDetails(
      db,
      kind,
      batch.map(({ entry }) => entry),
    );
  }

  // Les entrées absentes du nouveau cache sont gardées : des données de partie peuvent
  // y faire référence (modele-de-donnees.md §1). On les signale seulement.
  const present = new Set(entries.map((entry) => entry.id));
  const stale = [...existing.keys()].filter((id) => !present.has(id));
  if (stale.length > 0) {
    warn(`${kind}: ${stale.length} entries no longer in the cache, kept`);
  }

  return {
    total: entries.length,
    created,
    updated: changed.length - created,
    unchanged: entries.length - changed.length,
  };
}

// Tables de détail par type. Les colonnes d'une entrée convertie (srd.types.ts) portent les
// mêmes noms que celles de sa table.
const DETAIL_TABLES = {
  species,
  class: rule_class,
  subclass,
  background,
  feat,
  spell,
  item,
  monster,
  condition,
} as const;

function detailRow(entry: RuleEntry) {
  const { kind: _kind, text: _text, ...row } = entry;
  // La liste des classes d'un sort va dans class_spell, pas dans la table spell.
  const { classIds: _classIds, ...columns } = row as typeof row & { classIds?: string[] };
  return columns;
}

// Écrit la table de détail du type : remplace la ligne si elle existe.
async function writeDetails(db: Db, kind: RuleKind, entries: RuleEntry[]) {
  const table = DETAIL_TABLES[kind];
  const rows = entries.map(detailRow);
  // Le client convertit les noms en snake_case (casing de db/client.ts) : on fait de même ici.
  const set = Object.fromEntries(
    Object.keys(rows[0] ?? {})
      .filter((key) => key !== 'id')
      .map((key) => [
        key,
        sql.raw(`excluded."${key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())}"`),
      ]),
  );
  await db
    .insert(table)
    .values(rows as never)
    .onConflictDoUpdate({ target: table.id, set });
}

// Listes de sorts des classes : réécrites en entier, c'est une table de liaison sans historique.
async function writeClassSpells(db: Db, entries: RuleEntry[]) {
  const classIds = new Set(entries.filter((e) => e.kind === 'class').map((e) => e.id));
  const pairs = entries.flatMap((e) =>
    e.kind === 'spell'
      ? e.classIds
          .filter((classId) => classIds.has(classId))
          .map((classId) => ({ classId, spellId: e.id }))
      : [],
  );
  const current = await db.select().from(class_spell);
  const key = (p: { classId: string; spellId: string }) => `${p.classId}|${p.spellId}`;
  const wanted = new Set(pairs.map(key));
  const have = new Set(current.map(key));
  const toDelete = current.filter((p) => !wanted.has(key(p)));
  const toInsert = pairs.filter((p) => !have.has(key(p)));
  for (const p of toDelete) {
    await db
      .delete(class_spell)
      .where(sql`${class_spell.classId} = ${p.classId} AND ${class_spell.spellId} = ${p.spellId}`);
  }
  for (let i = 0; i < toInsert.length; i += BATCH) {
    await db.insert(class_spell).values(toInsert.slice(i, i + BATCH));
  }
}
