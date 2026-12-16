import type { CharacterDraftInput } from './character.ts';

// Personnages de référence (issues #28 et #118) : quatre brouillons complets, avec les données
// réelles du SRD 5.2. Leurs fiches attendues sont calculées à la main dans
// apps/server/src/modules/srd/srd.rules.test.ts, pas recopiées depuis le moteur. Les tests de
// l'API du moteur (#29) les réutilisent, et le web les montre comme exemples de fiches (#33).
//
// Ensemble, ils couvrent : les trois méthodes de caractéristiques, les bonus d'historique
// (+2/+1 et +1/+1/+1), une augmentation de niveau 4, l'expertise, le don Vigilant, armure
// lourde + bouclier, armure légère, sans armure, Défense sans armure + bouclier, les trois
// méthodes de PV, la Ténacité naine, une petite taille et un lanceur de sorts.

/** Guerrière humaine niveau 1, Soldat : armure lourde et bouclier, don Vigilant (Polyvalent). */
export const bruna = {
  speciesId: 'srd-2024_human',
  size: 'medium',
  backgroundId: 'srd-2024_soldier',
  abilityMethod: 'standardArray',
  baseAbilities: { STR: 15, DEX: 14, CON: 13, INT: 8, WIS: 12, CHA: 10 },
  backgroundBonuses: { STR: 2, CON: 1 },
  // Guerrier : perception et survie ; Humain (Doué) : intuition.
  skills: ['perception', 'survival', 'insight'],
  originFeatId: 'srd-2024_alert',
  levels: [{ level: 1, classId: 'srd-2024_fighter', hpMethod: 'max' }],
  inventory: [
    { itemId: 'srd-2024_chain-mail', equipped: true },
    { itemId: 'srd-2024_shield', equipped: true },
    { itemId: 'srd-2024_longsword', equipped: true },
  ],
} satisfies CharacterDraftInput;

/** Magicienne elfe niveau 3, Sage, Évocateur : achat de points, PV moyenne puis jet. */
export const elara = {
  speciesId: 'srd-2024_elf',
  backgroundId: 'srd-2024_sage',
  abilityMethod: 'pointBuy',
  // 8, 14, 14, 15, 12, 8 : 0 + 7 + 7 + 9 + 4 + 0 = 27 points.
  baseAbilities: { STR: 8, DEX: 14, CON: 14, INT: 15, WIS: 12, CHA: 8 },
  backgroundBonuses: { INT: 2, CON: 1 },
  // Magicien : investigation et médecine ; Elfe (Sens aiguisés) : perception.
  skills: ['investigation', 'medicine', 'perception'],
  levels: [
    { level: 1, classId: 'srd-2024_wizard', hpMethod: 'max' },
    { level: 2, classId: 'srd-2024_wizard', hpMethod: 'average' },
    {
      level: 3,
      classId: 'srd-2024_wizard',
      subclassId: 'srd-2024_evoker',
      hpMethod: 'roll',
      hpRoll: 5,
    },
  ],
  inventory: [{ itemId: 'srd-2024_quarterstaff', equipped: true }, { itemId: 'srd-2024_dagger' }],
} satisfies CharacterDraftInput;

/** Roublard halfelin niveau 2, Criminel : jets de caractéristiques, expertise, Vigilant. */
export const pip = {
  speciesId: 'srd-2024_halfling',
  backgroundId: 'srd-2024_criminal',
  abilityMethod: 'roll',
  baseAbilities: { STR: 10, DEX: 15, CON: 12, INT: 13, WIS: 11, CHA: 14 },
  backgroundBonuses: { DEX: 2, INT: 1 },
  // Roublard : 4 compétences. Escamotage et discrétion viennent de l'historique.
  skills: ['acrobatics', 'deception', 'perception', 'investigation'],
  levels: [
    {
      level: 1,
      classId: 'srd-2024_rogue',
      hpMethod: 'max',
      expertise: ['stealth', 'sleight-of-hand'],
    },
    { level: 2, classId: 'srd-2024_rogue', hpMethod: 'average' },
  ],
  inventory: [
    { itemId: 'srd-2024_leather-armor', equipped: true },
    { itemId: 'srd-2024_shortsword', equipped: true },
    { itemId: 'srd-2024_dagger', quantity: 2 },
  ],
} satisfies CharacterDraftInput;

/** Barbare naine niveau 5, Soldat, Berserker : Défense sans armure + bouclier, Ténacité naine. */
export const thorgar = {
  speciesId: 'srd-2024_dwarf',
  backgroundId: 'srd-2024_soldier',
  abilityMethod: 'standardArray',
  baseAbilities: { STR: 15, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
  backgroundBonuses: { STR: 1, DEX: 1, CON: 1 },
  // Barbare : perception et survie.
  skills: ['perception', 'survival'],
  levels: [
    { level: 1, classId: 'srd-2024_barbarian', hpMethod: 'max' },
    { level: 2, classId: 'srd-2024_barbarian', hpMethod: 'average' },
    {
      level: 3,
      classId: 'srd-2024_barbarian',
      subclassId: 'srd-2024_path-of-the-berserker',
      hpMethod: 'average',
    },
    {
      level: 4,
      classId: 'srd-2024_barbarian',
      hpMethod: 'average',
      abilityIncrease: { STR: 1, CON: 1 },
    },
    { level: 5, classId: 'srd-2024_barbarian', hpMethod: 'average' },
  ],
  inventory: [{ itemId: 'srd-2024_shield', equipped: true }, { itemId: 'srd-2024_greataxe' }],
} satisfies CharacterDraftInput;

export const referenceCharacters = { bruna, elara, pip, thorgar };
