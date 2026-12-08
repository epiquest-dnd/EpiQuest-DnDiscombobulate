import type { Ability, CharacterSheetDto, CreatureSize, FieldError, Skill } from '@epiquest/shared';

// Données de règles lues par le calcul de la fiche (docs/technique/moteur-de-regles.md).
// Elles viennent des colonnes `data` du schéma rules (donnees-de-regles.md §4) : le serveur
// les charge et les passe au moteur, qui ne connaît ni la base ni l'API.

export type ArmorCategory = 'light' | 'medium' | 'heavy' | 'shield';

export type ClassProgression = {
  /** Index 0 = niveau 1. */
  proficiencyBonus: number[];
  /** Par niveau de personnage, emplacements des sorts de niveau 1 à 9. */
  spellSlots: number[][] | null;
  /** Magie de pacte (Occultiste) : nombre d'emplacements et leur niveau, par niveau de personnage. */
  pactMagic: { slots: number[]; slotLevel: number[] } | null;
  cantrips: number[] | null;
  preparedSpells: number[] | null;
};

export type ClassRules = {
  id: string;
  hitDie: number;
  spellcastingAbility: Ability | null;
  savingThrows: Ability[];
  skillChoices: { count: number; options: Skill[] };
  armorTraining: ArmorCategory[];
  /** Défense sans armure : CA = 10 + ces modificateurs, quand on ne porte pas d'armure. */
  unarmoredDefense: { abilities: Ability[]; shieldAllowed: boolean } | null;
  progression: ClassProgression;
  /** Niveaux qui donnent une augmentation de caractéristique ou un don (4, 8… ; 6 et 14 en plus pour le Guerrier). */
  abilityScoreImprovementLevels: number[];
};

export type SubclassRules = { id: string; classId: string; level: number };

export type SpeciesRules = {
  id: string;
  /** Tailles possibles, celle par défaut en tête. */
  sizes: CreatureSize[];
  speedFt: number | null;
  /** PV max en plus à chaque niveau (Ténacité naine). */
  hpBonusPerLevel: number;
};

export type BackgroundRules = {
  id: string;
  featId: string | null;
  /** Caractéristiques auxquelles l'historique peut donner +2/+1 ou +1/+1/+1. */
  abilityScores: Ability[];
  skillProficiencies: Skill[];
};

export type FeatRules = { id: string; initiativeBonus: 'proficiencyBonus' | null };

export type ItemRules = {
  id: string;
  weightLb: number | null;
  armor: {
    category: ArmorCategory;
    acBase: number;
    addDexModifier: boolean;
    maxDexModifier: number | null;
    strengthRequired: number | null;
  } | null;
};

/** Accès aux données de règles par identifiant ; `undefined` pour un identifiant inconnu. */
export type RulesLookup = {
  class(id: string): ClassRules | undefined;
  subclass(id: string): SubclassRules | undefined;
  /** Sous-classes d'une classe. */
  subclassesOf(classId: string): SubclassRules[];
  species(id: string): SpeciesRules | undefined;
  background(id: string): BackgroundRules | undefined;
  feat(id: string): FeatRules | undefined;
  item(id: string): ItemRules | undefined;
};

// --- Fiche calculée ---------------------------------------------------------
// Types déduits des schémas de l'API (packages/shared/src/character-sheet.ts) : le moteur
// produit exactement ce que l'API décrit, sans seconde définition qui pourrait diverger.

export type CharacterSheet = CharacterSheetDto;
export type AbilitySheet = CharacterSheet['abilities']['STR'];
export type SkillSheet = CharacterSheet['skills']['arcana'];
export type Proficiency = SkillSheet['proficiency'];
export type ArmorClassSheet = CharacterSheet['armorClass'];
export type SpellcastingSheet = NonNullable<CharacterSheet['spellcasting']>;

/**
 * Résultat du calcul. `sheet` vaut `null` quand il manque l'essentiel (une classe au niveau 1,
 * les six caractéristiques). `issues` liste ce qui empêche de valider le brouillon, champ par
 * champ, au format FieldError de l'API (code à traduire côté client, ADR-0004).
 */
export type CharacterResult = { sheet: CharacterSheet | null; issues: FieldError[] };
