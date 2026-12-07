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

// Données de règles converties → données lues par le moteur de règles (RulesLookup).
// Les colonnes `data` sont écrites par srd.mapping.ts (donnees-de-regles.md §4) : on n'en prend
// que les champs dont le calcul de la fiche a besoin. Utilisé par les tests sur les personnages
// de référence, puis par l'API du moteur (#29) avec les données lues en base.

type Data = Record<string, unknown>;

export function rulesLookup(entries: RuleEntry[]): RulesLookup {
  const classes = new Map<string, ClassRules>();
  const subclasses = new Map<string, SubclassRules>();
  const species = new Map<string, SpeciesRules>();
  const backgrounds = new Map<string, BackgroundRules>();
  const feats = new Map<string, FeatRules>();
  const items = new Map<string, ItemRules>();

  for (const entry of entries) {
    const data = entry.data as Data;
    switch (entry.kind) {
      case 'class':
        classes.set(entry.id, {
          id: entry.id,
          hitDie: entry.hitDie,
          spellcastingAbility: entry.spellcastingAbility,
          savingThrows: data.savingThrows as ClassRules['savingThrows'],
          skillChoices: data.skillChoices as ClassRules['skillChoices'],
          armorTraining: data.armorTraining as ClassRules['armorTraining'],
          unarmoredDefense: data.unarmoredDefense as ClassRules['unarmoredDefense'],
          progression: data.progression as ClassRules['progression'],
        });
        break;
      case 'subclass':
        subclasses.set(entry.id, { id: entry.id, classId: entry.classId, level: entry.level });
        break;
      case 'species':
        species.set(entry.id, {
          id: entry.id,
          sizes: data.sizes as SpeciesRules['sizes'],
          speedFt: entry.speedFt,
          hpBonusPerLevel: (data.hpBonusPerLevel as number | undefined) ?? 0,
        });
        break;
      case 'background':
        backgrounds.set(entry.id, {
          id: entry.id,
          featId: entry.featId,
          abilityScores: data.abilityScores as BackgroundRules['abilityScores'],
          skillProficiencies: data.skillProficiencies as BackgroundRules['skillProficiencies'],
        });
        break;
      case 'feat':
        feats.set(entry.id, {
          id: entry.id,
          initiativeBonus: (data.initiativeBonus as FeatRules['initiativeBonus']) ?? null,
        });
        break;
      case 'item':
        items.set(entry.id, {
          id: entry.id,
          weightLb: entry.weightLb,
          armor: (data.armor as ItemRules['armor']) ?? null,
        });
        break;
      default:
        break;
    }
  }

  return {
    class: (id) => classes.get(id),
    subclass: (id) => subclasses.get(id),
    species: (id) => species.get(id),
    background: (id) => backgrounds.get(id),
    feat: (id) => feats.get(id),
    item: (id) => items.get(id),
  };
}
