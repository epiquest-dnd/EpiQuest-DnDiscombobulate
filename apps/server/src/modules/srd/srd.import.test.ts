import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { import_version, monster, rule_entry, rule_text, spell } from '../../db/schema/index.ts';
import { createTestDb, resetDb } from '../../test/db.ts';
import { readCache, type SrdCache } from './srd.cache.ts';
import { importSrd } from './srd.import.ts';

// Import complet du cache réel dans la base de test : critères d'acceptation de l'issue #20.
const { db, close } = createTestDb();
const cache = await readCache();

beforeEach(() => resetDb(db));
afterAll(close);

const count = async (table: typeof spell | typeof monster | typeof rule_entry) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(table))[0]!.n;

// Copie du cache où une entrée est modifiée, comme après une correction chez Open5e.
function withEditedSpell(key: string, edit: Record<string, unknown>): SrdCache {
  return {
    ...cache,
    resources: {
      ...cache.resources,
      spells: cache.resources.spells.map((s) => (s.key === key ? { ...s, ...edit } : s)),
    },
  };
}

describe('importSrd', () => {
  it('importe tout le SRD : nombre de sorts et monstre de référence', async () => {
    const { counts } = await importSrd(db, cache);

    expect(await count(spell)).toBe(339);
    expect(counts.spell).toEqual({ total: 339, created: 339, updated: 0, unchanged: 0 });

    const [aboleth] = await db
      .select({
        name: rule_text.name,
        challengeRating: monster.challengeRating,
        xp: monster.xp,
        creatureType: monster.creatureType,
        data: monster.data,
      })
      .from(monster)
      .innerJoin(rule_text, and(eq(rule_text.kind, 'monster'), eq(rule_text.entryId, monster.id)))
      .where(eq(monster.id, 'srd-2024_aboleth'));
    expect(aboleth).toMatchObject({
      name: 'Aboleth',
      challengeRating: 10,
      xp: 5900,
      creatureType: 'aberration',
      data: { armorClass: 17, hitPoints: 150 },
    });
  });

  it("enregistre la version de la source et de l'import", async () => {
    const { importId } = await importSrd(db, cache);

    const [version] = await db.select().from(import_version).where(eq(import_version.id, importId));
    expect(version).toMatchObject({
      source: 'open5e-v2',
      documentKey: 'srd-2024',
      cacheHash: cache.hash,
      fetchedAt: new Date(cache.manifest.fetchedAt),
      status: 'succeeded',
    });
    expect(version?.finishedAt).toBeInstanceOf(Date);
    const [entry] = await db
      .select({ importId: rule_entry.importId })
      .from(rule_entry)
      .where(and(eq(rule_entry.kind, 'spell'), eq(rule_entry.id, 'srd-2024_fireball')));
    expect(entry?.importId).toBe(importId);
  });

  it('est idempotent : relancer ne duplique ni ne réécrit rien', async () => {
    const first = await importSrd(db, cache);
    const entries = await count(rule_entry);

    const second = await importSrd(db, cache);

    expect(await count(rule_entry)).toBe(entries);
    for (const kind of Object.values(second.counts)) {
      expect(kind.created + kind.updated).toBe(0);
    }
    // Les entrées gardent l'import qui les a écrites ; seule une ligne import_version s'ajoute.
    const importIds = await db.selectDistinct({ id: rule_entry.importId }).from(rule_entry);
    expect(importIds).toEqual([{ id: first.importId }]);
    expect(await db.select().from(import_version)).toHaveLength(2);
  });

  it('ne réécrit que les entrées qui ont changé, et les repasse en relecture', async () => {
    await importSrd(db, cache);
    await db
      .update(rule_entry)
      .set({ review: 'checked' })
      .where(eq(rule_entry.id, 'srd-2024_fireball'));

    const { importId, counts } = await importSrd(
      db,
      withEditedSpell('srd-2024_fireball', { damage_roll: '9d6' }),
    );

    expect(counts.spell).toMatchObject({ created: 0, updated: 1, unchanged: 338 });
    const [fireball] = await db
      .select({ data: spell.data, review: rule_entry.review, importId: rule_entry.importId })
      .from(spell)
      .innerJoin(rule_entry, and(eq(rule_entry.kind, 'spell'), eq(rule_entry.id, spell.id)))
      .where(eq(spell.id, 'srd-2024_fireball'));
    expect(fireball).toMatchObject({ data: { damageRoll: '9d6' }, review: 'auto', importId });
  });

  it("n'écrit rien si une entrée est invalide, et marque l'import en échec", async () => {
    await expect(
      importSrd(db, withEditedSpell('srd-2024_fireball', { document: { key: 'vom' } })),
    ).rejects.toThrow(/document vom refused/);

    expect(await count(rule_entry)).toBe(0);
    const versions = await db.select({ status: import_version.status }).from(import_version);
    expect(versions).toEqual([{ status: 'failed' }]);
  });
});
