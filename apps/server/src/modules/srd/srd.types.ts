// Entrées du SRD converties, prêtes à écrire dans le schéma rules (modele-de-donnees.md §6.1).

export type RuleKind =
  | 'species'
  | 'class'
  | 'subclass'
  | 'background'
  | 'feat'
  | 'spell'
  | 'item'
  | 'monster'
  | 'condition';

export type Ability = 'STR' | 'DEX' | 'CON' | 'INT' | 'WIS' | 'CHA';

export type FeatCategory = 'origin' | 'general' | 'fightingStyle' | 'epicBoon';

export type ItemCategory = 'weapon' | 'armor' | 'gear' | 'tool' | 'mount' | 'vehicle' | 'magicItem';

/** Textes affichables d'une entrée, en anglais (langue de référence, ADR-0006). */
export type EntryText = {
  name: string;
  description: string | null;
  /** Textes secondaires, indexés par l'identifiant utilisé dans `data`. */
  extra: Record<string, unknown> | null;
};

type Base<K extends RuleKind, Columns> = {
  kind: K;
  id: string;
  text: EntryText;
  /** Données structurées, sans aucun texte affichable. */
  data: Record<string, unknown>;
} & Columns;

export type SpeciesEntry = Base<'species', { size: string | null; speedFt: number | null }>;
export type ClassEntry = Base<'class', { hitDie: number; spellcastingAbility: Ability | null }>;
export type SubclassEntry = Base<'subclass', { classId: string; level: number }>;
export type BackgroundEntry = Base<'background', { featId: string | null }>;
export type FeatEntry = Base<
  'feat',
  { category: FeatCategory; prerequisite: Record<string, unknown> | null }
>;
export type SpellEntry = Base<
  'spell',
  { level: number; school: string; ritual: boolean; concentration: boolean; classIds: string[] }
>;
export type ItemEntry = Base<
  'item',
  {
    category: ItemCategory;
    rarity: string | null;
    weightLb: number | null;
    costCp: number | null;
    requiresAttunement: boolean;
  }
>;
export type MonsterEntry = Base<
  'monster',
  { creatureType: string; size: string; challengeRating: number; xp: number }
>;
export type ConditionEntry = Base<'condition', object>;

export type RuleEntry =
  | SpeciesEntry
  | ClassEntry
  | SubclassEntry
  | BackgroundEntry
  | FeatEntry
  | SpellEntry
  | ItemEntry
  | MonsterEntry
  | ConditionEntry;

/** Bilan d'un import, enregistré dans import_version.counts. */
export type ImportCounts = Record<
  RuleKind,
  { total: number; created: number; updated: number; unchanged: number }
>;
