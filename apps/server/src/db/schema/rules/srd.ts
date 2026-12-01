import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { rules } from '../namespaces.ts';

// Données de règles du SRD 5.2 (docs/technique/modele-de-donnees.md §3 et §6.1).
// Tables du module srd : seul le script d'import y écrit (ADR-0006) ; l'application les lit.
// Aucune clé étrangère vers le schéma game : on peut tout réimporter sans toucher aux parties.

export const importStatusEnum = rules.enum('import_status', ['running', 'succeeded', 'failed']);

export const ruleKindEnum = rules.enum('rule_kind', [
  'species',
  'class',
  'subclass',
  'background',
  'feat',
  'spell',
  'item',
  'monster',
  'condition',
]);

// Statut de relecture (format-des-regles.md §7) : `auto` tant qu'un membre n'a pas comparé au SRD.
export const reviewEnum = rules.enum('review_status', ['auto', 'checked']);

export const abilityEnum = rules.enum('ability', ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);

export const featCategoryEnum = rules.enum('feat_category', [
  'origin',
  'general',
  'fightingStyle',
  'epicBoon',
]);

export const itemCategoryEnum = rules.enum('item_category', [
  'weapon',
  'armor',
  'gear',
  'tool',
  'mount',
  'vehicle',
  'magicItem',
]);

/** Une ligne par exécution de l'import. */
export const import_version = rules.table('import_version', {
  id: uuid().primaryKey(),
  source: text().notNull(),
  documentKey: text().notNull(),
  /** Empreinte SHA-256 du cache de réponses brutes (manifest.json). */
  cacheHash: text().notNull(),
  /** Date à laquelle le cache a été téléchargé depuis l'API. */
  fetchedAt: timestamp({ withTimezone: true }).notNull(),
  startedAt: timestamp({ withTimezone: true }).notNull(),
  finishedAt: timestamp({ withTimezone: true }),
  status: importStatusEnum().notNull(),
  /** Par type : entrées présentes, créées, modifiées, inchangées. */
  counts: jsonb().$type<Record<string, unknown>>(),
});

/** Table commune à toutes les données de règles. */
export const rule_entry = rules.table(
  'rule_entry',
  {
    kind: ruleKindEnum().notNull(),
    /** Clé Open5e (`srd-2024_fireball`), unique par type seulement : `srd-2024_shield` est un sort et un objet. */
    id: text().notNull(),
    /** Dernier import qui a modifié l'entrée. */
    importId: uuid()
      .notNull()
      .references(() => import_version.id),
    review: reviewEnum().notNull().default('auto'),
    /** Empreinte de l'entrée convertie : un import qui ne change rien n'écrit rien. */
    sourceHash: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.id] })],
);

/** Textes affichables, par langue (`en` = référence). Jamais lus par le moteur. */
export const rule_text = rules.table(
  'rule_text',
  {
    kind: ruleKindEnum().notNull(),
    entryId: text().notNull(),
    lang: text().notNull(),
    name: text().notNull(),
    description: text(),
    /** Textes secondaires (traits, capacités, actions…), indexés par leur identifiant dans `data`. */
    extra: jsonb().$type<Record<string, unknown>>(),
  },
  (table) => [
    primaryKey({ columns: [table.kind, table.entryId, table.lang] }),
    foreignKey({
      columns: [table.kind, table.entryId],
      foreignColumns: [rule_entry.kind, rule_entry.id],
    }).onDelete('cascade'),
    // Recherche par nom (bestiaire, assistant) : index trigrammes, extension pg_trgm.
    index('rule_text_name_trgm_idx').using('gin', sql`${table.name} gin_trgm_ops`),
    index('rule_text_lang_idx').on(table.lang),
  ],
);

// Colonnes communes aux tables de détail : la clé Open5e, et le type, constant, qui sert à la
// clé étrangère (kind, id) vers rule_entry.
type Kind = (typeof ruleKindEnum.enumValues)[number];

const detail = (kind: Kind) => ({
  id: text().primaryKey(),
  kind: ruleKindEnum()
    .notNull()
    .generatedAlwaysAs(sql.raw(`'${kind}'::rules.rule_kind`)),
});

const entryFk = (table: { kind: AnyPgColumn; id: AnyPgColumn }) =>
  foreignKey({
    columns: [table.kind, table.id],
    foreignColumns: [rule_entry.kind, rule_entry.id],
  }).onDelete('cascade');

const data = () => jsonb().$type<Record<string, unknown>>().notNull();

export const species = rules.table(
  'species',
  { ...detail('species'), size: text(), speedFt: integer(), data: data() },
  (table) => [entryFk(table)],
);

export const rule_class = rules.table(
  'class',
  {
    ...detail('class'),
    hitDie: integer().notNull(),
    spellcastingAbility: abilityEnum(),
    data: data(),
  },
  (table) => [entryFk(table)],
);

export const subclass = rules.table(
  'subclass',
  {
    ...detail('subclass'),
    classId: text()
      .notNull()
      .references(() => rule_class.id, { onDelete: 'cascade' }),
    /** Niveau auquel la classe choisit sa sous-classe. */
    level: integer().notNull(),
    data: data(),
  },
  (table) => [entryFk(table), index('subclass_class_id_idx').on(table.classId)],
);

export const feat = rules.table(
  'feat',
  {
    ...detail('feat'),
    category: featCategoryEnum().notNull(),
    prerequisite: jsonb().$type<Record<string, unknown>>(),
    data: data(),
  },
  (table) => [entryFk(table)],
);

export const background = rules.table(
  'background',
  { ...detail('background'), featId: text().references(() => feat.id), data: data() },
  (table) => [entryFk(table)],
);

export const spell = rules.table(
  'spell',
  {
    ...detail('spell'),
    level: integer().notNull(),
    school: text().notNull(),
    ritual: boolean().notNull(),
    concentration: boolean().notNull(),
    data: data(),
  },
  (table) => [entryFk(table), index('spell_level_idx').on(table.level)],
);

export const class_spell = rules.table(
  'class_spell',
  {
    classId: text()
      .notNull()
      .references(() => rule_class.id, { onDelete: 'cascade' }),
    spellId: text()
      .notNull()
      .references(() => spell.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.classId, table.spellId] }),
    index('class_spell_spell_id_idx').on(table.spellId),
  ],
);

export const item = rules.table(
  'item',
  {
    ...detail('item'),
    category: itemCategoryEnum().notNull(),
    rarity: text(),
    weightLb: numeric({ mode: 'number' }),
    costCp: integer(),
    requiresAttunement: boolean().notNull(),
    data: data(),
  },
  (table) => [entryFk(table), index('item_category_idx').on(table.category)],
);

export const monster = rules.table(
  'monster',
  {
    ...detail('monster'),
    creatureType: text().notNull(),
    size: text().notNull(),
    challengeRating: numeric({ mode: 'number' }).notNull(),
    xp: integer().notNull(),
    data: data(),
  },
  (table) => [
    entryFk(table),
    index('monster_search_idx').on(table.creatureType, table.challengeRating, table.size),
  ],
);

export const condition = rules.table(
  'condition',
  { ...detail('condition'), data: data() },
  (table) => [entryFk(table)],
);
