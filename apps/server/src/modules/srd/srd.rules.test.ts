import { computeCharacter, type CharacterSheet } from '@epiquest/rules-engine';
import { characterDraftSchema, type CharacterDraftInput } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { bruna, elara, pip, thorgar } from '../../test/reference-characters.ts';
import { readCache } from './srd.cache.ts';
import { mapCache } from './srd.mapping.ts';
import { rulesLookup } from './srd.rules.ts';

// Personnages de référence calculés avec les données réelles du SRD 5.2 (issues #28 et #118).
// Chaque valeur attendue est calculée à la main en commentaire, d'après les règles du SRD.

const rules = rulesLookup(mapCache((await readCache()).resources));

function compute(draft: CharacterDraftInput) {
  return computeCharacter(characterDraftSchema.parse(draft), rules);
}

function sheetOf(draft: CharacterDraftInput): CharacterSheet {
  const { sheet, issues } = compute(draft);
  expect(issues).toEqual([]);
  if (!sheet) throw new Error('no sheet');
  return sheet;
}

const scores = (sheet: CharacterSheet) =>
  Object.fromEntries(Object.entries(sheet.abilities).map(([a, s]) => [a, s.score]));
const modifiers = (sheet: CharacterSheet) =>
  Object.fromEntries(Object.entries(sheet.abilities).map(([a, s]) => [a, s.modifier]));
const saves = (sheet: CharacterSheet) =>
  Object.fromEntries(Object.entries(sheet.abilities).map(([a, s]) => [a, s.savingThrow.bonus]));
const proficientSaves = (sheet: CharacterSheet) =>
  Object.entries(sheet.abilities)
    .filter(([, s]) => s.savingThrow.proficient)
    .map(([a]) => a);
const skillBonuses = (sheet: CharacterSheet, skills: string[]) =>
  Object.fromEntries(skills.map((skill) => [skill, sheet.skills[skill as 'arcana'].bonus]));

describe('Bruna, guerrière humaine niveau 1', () => {
  const sheet = sheetOf(bruna);

  it('#28 : caractéristiques, maîtrise, sauvegardes, compétences', () => {
    // FOR 15 + 2 (Soldat) = 17, CON 13 + 1 = 14.
    expect(scores(sheet)).toEqual({ STR: 17, DEX: 14, CON: 14, INT: 8, WIS: 12, CHA: 10 });
    expect(modifiers(sheet)).toEqual({ STR: 3, DEX: 2, CON: 2, INT: -1, WIS: 1, CHA: 0 });
    expect(sheet.proficiencyBonus).toBe(2);
    // Guerrier : sauvegardes de Force et de Constitution (+2).
    expect(proficientSaves(sheet)).toEqual(['STR', 'CON']);
    expect(saves(sheet)).toEqual({ STR: 5, DEX: 2, CON: 4, INT: -1, WIS: 1, CHA: 0 });
    // Soldat : athlétisme, intimidation ; choix : perception, survie, intuition.
    expect(
      skillBonuses(sheet, [
        'athletics',
        'intimidation',
        'perception',
        'survival',
        'insight',
        'stealth',
      ]),
    ).toEqual({
      athletics: 5,
      intimidation: 2,
      perception: 3,
      survival: 3,
      insight: 3,
      stealth: 2,
    });
    expect(sheet.skills.stealth.proficiency).toBe('none');
    expect(sheet.passivePerception).toBe(13);
    // Vigilant : Dex (+2) + maîtrise (+2).
    expect(sheet.initiative).toBe(4);
  });

  it('#118 : CA, PV, poids porté', () => {
    // Cotte de mailles 16 (sans Dex) + bouclier 2.
    expect(sheet.armorClass).toEqual({
      value: 18,
      base: 'armor',
      armorId: 'srd-2024_chain-mail',
      shieldId: 'srd-2024_shield',
    });
    // d10 au maximum + Con 2.
    expect(sheet.hitPoints).toEqual({ max: 12, hitDice: { die: 10, count: 1 } });
    // Force 17 ≥ 13 exigée par la cotte de mailles : vitesse normale.
    expect(sheet.speedFt).toBe(30);
    // 55 + 6 + 3 lb ; capacité 17 × 15.
    expect(sheet.carrying).toEqual({
      weightLb: 64,
      capacityLb: 255,
      dragLiftPushLb: 510,
      overCapacity: false,
    });
    expect(sheet.spellcasting).toBeNull();
  });
});

describe('Elara, magicienne elfe niveau 3', () => {
  const sheet = sheetOf(elara);

  it('#28 : caractéristiques, maîtrise, sauvegardes, compétences', () => {
    // INT 15 + 2 (Sage) = 17, CON 14 + 1 = 15.
    expect(scores(sheet)).toEqual({ STR: 8, DEX: 14, CON: 15, INT: 17, WIS: 12, CHA: 8 });
    expect(sheet.proficiencyBonus).toBe(2);
    expect(proficientSaves(sheet)).toEqual(['INT', 'WIS']);
    expect(saves(sheet)).toEqual({ STR: -1, DEX: 2, CON: 2, INT: 5, WIS: 3, CHA: -1 });
    // Sage : arcanes, histoire ; choix : investigation, médecine, perception (Elfe).
    expect(
      skillBonuses(sheet, ['arcana', 'history', 'investigation', 'medicine', 'perception']),
    ).toEqual({ arcana: 5, history: 5, investigation: 5, medicine: 3, perception: 3 });
    expect(sheet.passivePerception).toBe(13);
    expect(sheet.initiative).toBe(2);
    expect(sheet.subclassId).toBe('srd-2024_evoker');
  });

  it('#118 : CA, PV, emplacements de sorts, poids porté', () => {
    // Sans armure : 10 + Dex 2.
    expect(sheet.armorClass).toEqual({
      value: 12,
      base: 'unarmored',
      armorId: null,
      shieldId: null,
    });
    // Niveau 1 : 6 + 2 ; niveau 2 : moyenne 4 + 2 ; niveau 3 : jet de 5 + 2.
    expect(sheet.hitPoints).toEqual({ max: 21, hitDice: { die: 6, count: 3 } });
    // Intelligence : DD 8 + 2 + 3, attaque +5 ; table du Magicien au niveau 3.
    expect(sheet.spellcasting).toEqual({
      classId: 'srd-2024_wizard',
      ability: 'INT',
      saveDc: 13,
      attackBonus: 5,
      slots: [4, 2, 0, 0, 0, 0, 0, 0, 0],
      pactMagic: null,
      cantrips: 3,
      preparedSpells: 6,
    });
    // Bâton 4 lb + dague 1 lb ; capacité 8 × 15.
    expect(sheet.carrying).toMatchObject({ weightLb: 5, capacityLb: 120 });
  });
});

describe('Pip, roublard halfelin niveau 2', () => {
  const sheet = sheetOf(pip);

  it('#28 : caractéristiques, sauvegardes, compétences avec expertise', () => {
    // DEX 15 + 2 (Criminel) = 17, INT 13 + 1 = 14.
    expect(scores(sheet)).toEqual({ STR: 10, DEX: 17, CON: 12, INT: 14, WIS: 11, CHA: 14 });
    expect(proficientSaves(sheet)).toEqual(['DEX', 'INT']);
    expect(saves(sheet)).toEqual({ STR: 0, DEX: 5, CON: 1, INT: 4, WIS: 0, CHA: 2 });
    // Expertise : Dex 3 + 2 × 2 = 7.
    expect(sheet.skills.stealth).toEqual({ ability: 'DEX', bonus: 7, proficiency: 'expertise' });
    expect(sheet.skills['sleight-of-hand'].bonus).toBe(7);
    expect(
      skillBonuses(sheet, ['acrobatics', 'deception', 'perception', 'investigation', 'athletics']),
    ).toEqual({ acrobatics: 5, deception: 4, perception: 2, investigation: 4, athletics: 0 });
    expect(sheet.passivePerception).toBe(12);
    // Criminel → Vigilant : Dex 3 + maîtrise 2.
    expect(sheet.initiative).toBe(5);
  });

  it('#118 : CA, PV, taille, poids porté', () => {
    // Armure de cuir 11 + Dex 3.
    expect(sheet.armorClass).toMatchObject({ value: 14, base: 'armor' });
    // 8 + 1, puis moyenne 5 + 1.
    expect(sheet.hitPoints).toEqual({ max: 15, hitDice: { die: 8, count: 2 } });
    expect(sheet.size).toBe('small');
    // 10 + 2 + 2 × 1 lb ; un Petit porte autant qu'un Moyen : 10 × 15.
    expect(sheet.carrying).toMatchObject({ weightLb: 14, capacityLb: 150 });
  });
});

describe('Thorgar, barbare naine niveau 5', () => {
  const sheet = sheetOf(thorgar);

  it('#28 : augmentation de niveau 4, maîtrise au niveau 5', () => {
    // FOR 15 + 1 (Soldat) + 1 (niveau 4) = 17 ; CON 14 + 1 + 1 = 16 ; DEX 13 + 1 = 14.
    expect(scores(sheet)).toEqual({ STR: 17, DEX: 14, CON: 16, INT: 8, WIS: 12, CHA: 10 });
    expect(sheet.proficiencyBonus).toBe(3);
    expect(saves(sheet)).toEqual({ STR: 6, DEX: 2, CON: 6, INT: -1, WIS: 1, CHA: 0 });
    expect(skillBonuses(sheet, ['athletics', 'intimidation', 'perception', 'survival'])).toEqual({
      athletics: 6,
      intimidation: 3,
      perception: 4,
      survival: 4,
    });
    expect(sheet.passivePerception).toBe(14);
    expect(sheet.subclassId).toBe('srd-2024_path-of-the-berserker');
  });

  it('#118 : Défense sans armure avec bouclier, Ténacité naine', () => {
    // 10 + Dex 2 + Con 3, bouclier permis au Barbare : + 2.
    expect(sheet.armorClass).toEqual({
      value: 17,
      base: 'unarmoredDefense',
      armorId: null,
      shieldId: 'srd-2024_shield',
    });
    // Niveau 1 : 12 + 3 + 1 ; niveaux 2 à 5 : (7 + 3 + 1) × 4.
    expect(sheet.hitPoints).toEqual({ max: 60, hitDice: { die: 12, count: 5 } });
    expect(sheet.carrying).toMatchObject({ weightLb: 13, capacityLb: 255 });
  });
});

describe('cas limites avec les données du SRD', () => {
  it('le Moine perd sa Défense sans armure avec un bouclier', () => {
    const monk = {
      ...thorgar,
      levels: [{ level: 1, classId: 'srd-2024_monk', hpMethod: 'max' }],
      baseAbilities: { STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 16, CHA: 8 },
      backgroundBonuses: {},
    } satisfies CharacterDraftInput;
    // Sans bouclier : 10 + Dex 3 + Sag 3.
    expect(sheetOf({ ...monk, inventory: [] }).armorClass).toMatchObject({
      value: 16,
      base: 'unarmoredDefense',
    });
    // Avec : 10 + Dex 3 + bouclier 2.
    expect(sheetOf(monk).armorClass).toMatchObject({ value: 15, base: 'unarmored' });
  });

  it('armure lourde sans la Force exigée : vitesse réduite de 10 pieds', () => {
    const weak = { ...bruna, baseAbilities: { ...bruna.baseAbilities, STR: 10 } };
    // FOR 10 + 2 = 12 < 13 exigés par la cotte de mailles.
    expect(sheetOf(weak).speedFt).toBe(20);
  });

  it('Occultiste niveau 5 : magie de pacte', () => {
    const warlock = {
      ...elara,
      levels: [1, 2, 3, 4, 5].map((level) => ({
        level,
        classId: 'srd-2024_warlock',
        hpMethod: level === 1 ? ('max' as const) : ('average' as const),
      })),
    } satisfies CharacterDraftInput;
    expect(sheetOf(warlock).spellcasting).toMatchObject({
      ability: 'CHA',
      slots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      pactMagic: { slots: 2, slotLevel: 3 },
      cantrips: 3,
    });
  });

  it('signale une référence inconnue, sans fiche si la classe manque', () => {
    const { sheet, issues } = compute({
      ...bruna,
      levels: [{ level: 1, classId: 'srd-2024_necromancer', hpMethod: 'max' }],
    });
    expect(sheet).toBeNull();
    expect(issues).toEqual([
      {
        path: 'levels.0.classId',
        code: 'character.unknownClass',
        params: { id: 'srd-2024_necromancer' },
      },
    ]);
  });
});
