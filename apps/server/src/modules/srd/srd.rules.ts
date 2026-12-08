import type {
  BackgroundRules,
  ClassRules,
  FeatRules,
  ItemRules,
  RulesLookup,
  SpeciesRules,
  SubclassRules,
} from '@epiquest/rules-engine';
import type { RuleEntry } from './srd.types.ts';

// Données de règles → données lues par le moteur de règles (RulesLookup).
// Les colonnes `data` sont écrites par srd.mapping.ts (donnees-de-regles.md §4) : on n'en prend
// que les champs dont le calcul de la fiche a besoin. Les mêmes convertisseurs servent aux
// entrées tirées du cache (tests) et aux lignes lues en base (rules.repository.drizzle.ts).

type Data = Record<string, unknown>;

export type ClassRow = Pick<ClassRules, 'id' | 'hitDie' | 'spellcastingAbility'> & { data: Data };
export type SubclassRow = SubclassRules;
export type SpeciesRow = { id: string; speedFt: number | null; data: Data };
export type BackgroundRow = { id: string; featId: string | null; data: Data };
export type FeatRow = { id: string; data: Data };
export type ItemRow = { id: string; weightLb: number | null; data: Data };

export function toClassRules({ id, hitDie, spellcastingAbility, data }: ClassRow): ClassRules {
  const features = (data.features ?? []) as { id: string; levels: number[] }[];
  return {
    id,
    hitDie,
    spellcastingAbility,
    savingThrows: data.savingThrows as ClassRules['savingThrows'],
    skillChoices: data.skillChoices as ClassRules['skillChoices'],
    armorTraining: data.armorTraining as ClassRules['armorTraining'],
    unarmoredDefense: (data.unarmoredDefense as ClassRules['unarmoredDefense']) ?? null,
    progression: data.progression as ClassRules['progression'],
    // Capacité « Ability Score Improvement » de la classe (clé Open5e `…_ability-score-improvement`).
    abilityScoreImprovementLevels:
      features.find((f) => f.id.endsWith('_ability-score-improvement'))?.levels ?? [],
  };
}

export function toSpeciesRules({ id, speedFt, data }: SpeciesRow): SpeciesRules {
  return {
    id,
    sizes: data.sizes as SpeciesRules['sizes'],
    speedFt,
    hpBonusPerLevel: (data.hpBonusPerLevel as number | undefined) ?? 0,
  };
}

export function toBackgroundRules({ id, featId, data }: BackgroundRow): BackgroundRules {
  return {
    id,
    featId,
    abilityScores: data.abilityScores as BackgroundRules['abilityScores'],
    skillProficiencies: data.skillProficiencies as BackgroundRules['skillProficiencies'],
  };
}

export function toFeatRules({ id, data }: FeatRow): FeatRules {
  return { id, initiativeBonus: (data.initiativeBonus as FeatRules['initiativeBonus']) ?? null };
}

export function toItemRules({ id, weightLb, data }: ItemRow): ItemRules {
  return { id, weightLb, armor: (data.armor as ItemRules['armor']) ?? null };
}

export type RulesRows = {
  classes: ClassRow[];
  subclasses: SubclassRow[];
  species: SpeciesRow[];
  backgrounds: BackgroundRow[];
  feats: FeatRow[];
  items: ItemRow[];
};

/** Index en mémoire des données de règles, consulté par le moteur. */
export function lookupFromRows(rows: RulesRows): RulesLookup {
  const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
  const classes = byId(rows.classes.map(toClassRules));
  const subclasses = byId(rows.subclasses);
  const species = byId(rows.species.map(toSpeciesRules));
  const backgrounds = byId(rows.backgrounds.map(toBackgroundRules));
  const feats = byId(rows.feats.map(toFeatRules));
  const items = byId(rows.items.map(toItemRules));
  return {
    class: (id) => classes.get(id),
    subclass: (id) => subclasses.get(id),
    subclassesOf: (classId) => rows.subclasses.filter((s) => s.classId === classId),
    species: (id) => species.get(id),
    background: (id) => backgrounds.get(id),
    feat: (id) => feats.get(id),
    item: (id) => items.get(id),
  };
}

/** Index tiré des entrées converties depuis le cache (tests, sans base). */
export function rulesLookup(entries: RuleEntry[]): RulesLookup {
  const rows: RulesRows = {
    classes: [],
    subclasses: [],
    species: [],
    backgrounds: [],
    feats: [],
    items: [],
  };
  for (const entry of entries) {
    switch (entry.kind) {
      case 'class':
        rows.classes.push(entry);
        break;
      case 'subclass':
        rows.subclasses.push({ id: entry.id, classId: entry.classId, level: entry.level });
        break;
      case 'species':
        rows.species.push(entry);
        break;
      case 'background':
        rows.backgrounds.push(entry);
        break;
      case 'feat':
        rows.feats.push(entry);
        break;
      case 'item':
        rows.items.push(entry);
        break;
      default:
        break;
    }
  }
  return lookupFromRows(rows);
}
