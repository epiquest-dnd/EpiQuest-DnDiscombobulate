import { characterDraftSchema, type CharacterDraftInput } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import type { ClassRules, ItemRules, RulesLookup } from './character.types.ts';
import { computeCharacter, proficiencyBonusAt } from './compute.ts';

// Calcul de la fiche sur de petites données écrites à la main : cas limites des règles et
// erreurs de brouillon. Les personnages de référence, avec les données réelles du SRD, sont
// testés côté serveur (apps/server/src/modules/srd/srd.rules.test.ts).

const PB = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6];

const fighter: ClassRules = {
  id: 'fighter',
  hitDie: 10,
  spellcastingAbility: null,
  savingThrows: ['STR', 'CON'],
  skillChoices: { count: 2, options: ['athletics', 'perception'] },
  armorTraining: ['light', 'medium', 'heavy', 'shield'],
  unarmoredDefense: null,
  progression: {
    proficiencyBonus: PB,
    spellSlots: null,
    pactMagic: null,
    cantrips: null,
    preparedSpells: null,
  },
  abilityScoreImprovementLevels: [4, 6, 8, 12, 14, 16],
};

const champion = { id: 'champion', classId: 'fighter', level: 3 };

const armor = (
  id: string,
  a: Partial<NonNullable<ItemRules['armor']>>,
  weightLb = 10,
): ItemRules => ({
  id,
  weightLb,
  armor: {
    category: 'medium',
    acBase: 10,
    addDexModifier: false,
    maxDexModifier: null,
    strengthRequired: null,
    ...a,
  },
});

const items: Record<string, ItemRules> = {
  breastplate: armor('breastplate', { acBase: 14, addDexModifier: true, maxDexModifier: 2 }, 20),
  leather: armor('leather', { category: 'light', acBase: 11, addDexModifier: true }),
  shield: armor('shield', { category: 'shield', acBase: 2 }, 6),
  ring: { id: 'ring', weightLb: null, armor: null },
  anvil: { id: 'anvil', weightLb: 300, armor: null },
};

const rules: RulesLookup = {
  class: (id) => ({ fighter })[id],
  subclass: (id) => ({ champion })[id],
  subclassesOf: (classId) => (classId === 'fighter' ? [champion] : []),
  species: (id) =>
    ({ human: { id: 'human', sizes: ['medium', 'small'], speedFt: 30, hpBonusPerLevel: 0 } })[
      id
    ] as ReturnType<RulesLookup['species']>,
  background: (id) =>
    ({
      soldier: {
        id: 'soldier',
        featId: null,
        abilityScores: ['STR', 'DEX', 'CON'],
        skillProficiencies: ['athletics'],
      },
    })[id] as ReturnType<RulesLookup['background']>,
  feat: () => undefined,
  item: (id) => items[id],
};

const base: CharacterDraftInput = {
  speciesId: 'human',
  backgroundId: 'soldier',
  baseAbilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
  levels: [{ level: 1, classId: 'fighter', hpMethod: 'max' }],
};

function compute(draft: Partial<CharacterDraftInput>) {
  return computeCharacter(characterDraftSchema.parse({ ...base, ...draft }), rules);
}

function sheetOf(draft: Partial<CharacterDraftInput>) {
  const { sheet, issues } = compute(draft);
  expect(issues).toEqual([]);
  return sheet!;
}

const levels = (count: number, extra: Partial<CharacterDraftInput['levels'] & object> = {}) =>
  Array.from({ length: count }, (_, i) => ({
    level: i + 1,
    classId: 'fighter',
    hpMethod: i === 0 ? ('max' as const) : ('average' as const),
    ...extra,
  }));

describe('caractéristiques et maîtrise', () => {
  it('bonus de maîtrise : table de la classe, règle générale si elle manque', () => {
    expect(sheetOf({ levels: levels(9) }).proficiencyBonus).toBe(4);
    const noTable = { progression: { ...fighter.progression, proficiencyBonus: [] } };
    expect([1, 4, 5, 9, 13, 17, 20].map((level) => proficiencyBonusAt(noTable, level))).toEqual([
      2, 2, 3, 4, 5, 6, 6,
    ]);
  });

  it('les augmentations ne dépassent pas 20', () => {
    const { sheet, issues } = compute({
      baseAbilities: { ...base.baseAbilities, STR: 19 },
      backgroundBonuses: { STR: 2, DEX: 1 },
    });
    expect(sheet?.abilities.STR.score).toBe(20);
    expect(issues).toEqual([
      { path: 'abilities.STR', code: 'character.abilityAboveMaximum', params: { max: 20 } },
    ]);
  });

  it('refuse un bonus d’historique hors de ses caractéristiques ou mal réparti', () => {
    expect(compute({ backgroundBonuses: { INT: 2, STR: 1 } }).issues).toEqual([
      {
        path: 'backgroundBonuses.INT',
        code: 'character.backgroundBonusNotAllowed',
        params: { allowed: 'STR, DEX, CON' },
      },
    ]);
    const { sheet, issues } = compute({ backgroundBonuses: { STR: 2, DEX: 2 } });
    expect(issues).toEqual([
      { path: 'backgroundBonuses', code: 'character.invalidBackgroundBonuses' },
    ]);
    expect(sheet?.abilities.STR.score).toBe(10);
  });

  it('refuse une augmentation de niveau qui n’est ni +2 ni +1/+1', () => {
    const draft = { levels: levels(4) };
    draft.levels[3] = { ...draft.levels[3]!, abilityIncrease: { STR: 1 } } as never;
    expect(compute(draft).issues).toEqual([
      { path: 'levels.3.abilityIncrease', code: 'character.invalidAbilityIncrease' },
    ]);
  });

  it('expertise sans maîtrise : signalée et ignorée', () => {
    const { sheet, issues } = compute({
      levels: [
        { level: 1, classId: 'fighter', hpMethod: 'max', expertise: ['athletics', 'stealth'] },
      ],
    });
    expect(sheet?.skills.athletics).toMatchObject({ bonus: 4, proficiency: 'expertise' });
    expect(sheet?.skills.stealth.proficiency).toBe('none');
    expect(issues).toEqual([
      {
        path: 'levels.0.expertise.1',
        code: 'character.expertiseWithoutProficiency',
        params: { skill: 'stealth' },
      },
    ]);
  });
});

describe('classe d’armure', () => {
  const dex = (DEX: number) => ({ baseAbilities: { ...base.baseAbilities, DEX } });

  it('armure intermédiaire : Dextérité plafonnée à +2', () => {
    const inventory = [{ itemId: 'breastplate', equipped: true }];
    expect(sheetOf({ ...dex(18), inventory }).armorClass.value).toBe(16);
    expect(sheetOf({ ...dex(12), inventory }).armorClass.value).toBe(15);
  });

  it('armure légère : toute la Dextérité, même négative', () => {
    expect(
      sheetOf({ ...dex(8), inventory: [{ itemId: 'leather', equipped: true }] }).armorClass.value,
    ).toBe(10);
  });

  it('un objet non équipé ne compte pas', () => {
    expect(
      sheetOf({ inventory: [{ itemId: 'breastplate', equipped: false }] }).armorClass,
    ).toMatchObject({
      value: 10,
      base: 'unarmored',
    });
  });

  it('deux armures ou deux boucliers : signalés, seul le premier compte', () => {
    const { sheet, issues } = compute({
      inventory: [
        { itemId: 'leather', equipped: true },
        { itemId: 'breastplate', equipped: true },
        { itemId: 'shield', equipped: true },
        { itemId: 'shield', equipped: true },
      ],
    });
    expect(sheet?.armorClass).toMatchObject({ value: 13, armorId: 'leather' });
    expect(issues.map((i) => [i.path, i.code])).toEqual([
      ['inventory.1.equipped', 'character.severalArmors'],
      ['inventory.3.equipped', 'character.severalShields'],
    ]);
  });
});

describe('points de vie', () => {
  it('au moins 1 PV par niveau, même avec une Constitution négative', () => {
    const lowCon = { baseAbilities: { ...base.baseAbilities, CON: 3 } };
    // d10 max - 4 = 6 ; puis moyenne 6 - 4 = 2 ; jet de 1 - 4 → 1.
    const draft = {
      ...lowCon,
      levels: [
        { level: 1, classId: 'fighter', hpMethod: 'max' as const },
        { level: 2, classId: 'fighter', hpMethod: 'average' as const },
        { level: 3, classId: 'fighter', hpMethod: 'roll' as const, hpRoll: 1 },
      ],
    };
    expect(sheetOf(draft).hitPoints.max).toBe(9);
  });

  it('le niveau 1 compte toujours le dé au maximum', () => {
    const draft = { levels: [{ level: 1, classId: 'fighter', hpMethod: 'average' as const }] };
    expect(sheetOf(draft).hitPoints.max).toBe(10);
  });

  it('jet de PV manquant ou impossible : signalé, moyenne utilisée', () => {
    const { sheet, issues } = compute({
      levels: [
        { level: 1, classId: 'fighter', hpMethod: 'max' },
        { level: 2, classId: 'fighter', hpMethod: 'roll' },
        { level: 3, classId: 'fighter', hpMethod: 'roll', hpRoll: 11 },
      ],
    });
    expect(sheet?.hitPoints.max).toBe(10 + 6 + 6);
    expect(issues).toEqual([
      { path: 'levels.1.hpRoll', code: 'character.missingHpRoll' },
      { path: 'levels.2.hpRoll', code: 'character.hpRollOutOfRange', params: { max: 10 } },
    ]);
  });
});

describe('taille et charge', () => {
  it('taille choisie parmi celles de l’espèce', () => {
    expect(sheetOf({ size: 'small' }).size).toBe('small');
    expect(compute({ size: 'large' }).issues).toEqual([
      { path: 'size', code: 'character.sizeNotAvailable', params: { allowed: 'medium, small' } },
    ]);
  });

  it('au-delà de la capacité de charge', () => {
    expect(sheetOf({ inventory: [{ itemId: 'anvil' }] }).carrying).toEqual({
      weightLb: 300,
      capacityLb: 150,
      dragLiftPushLb: 300,
      overCapacity: true,
    });
  });

  it('au plus 3 objets harmonisés', () => {
    const inventory = Array.from({ length: 4 }, () => ({ itemId: 'ring', attuned: true }));
    expect(compute({ inventory }).issues).toEqual([
      { path: 'inventory', code: 'character.tooManyAttunedItems', params: { max: 3 } },
    ]);
  });
});

describe('brouillon incomplet ou invalide', () => {
  it('sans classe ni caractéristiques : pas de fiche, chaque manque signalé', () => {
    const { sheet, issues } = computeCharacter(characterDraftSchema.parse({}), rules);
    expect(sheet).toBeNull();
    expect(issues.map((i) => i.path)).toEqual([
      'levels',
      'baseAbilities.STR',
      'baseAbilities.DEX',
      'baseAbilities.CON',
      'baseAbilities.INT',
      'baseAbilities.WIS',
      'baseAbilities.CHA',
    ]);
  });

  it('références inconnues', () => {
    const { issues } = compute({
      speciesId: 'dragon',
      backgroundId: 'pirate',
      inventory: [{ itemId: 'lightsaber' }],
    });
    expect(issues.map((i) => i.code)).toEqual([
      'character.unknownSpecies',
      'character.unknownBackground',
      'character.unknownItem',
    ]);
  });

  it('niveaux dans le désordre et multiclassage', () => {
    const { issues } = compute({
      levels: [
        { level: 1, classId: 'fighter', hpMethod: 'max' },
        { level: 3, classId: 'wizard', hpMethod: 'average' },
      ],
    });
    expect(issues).toEqual([
      { path: 'levels.1.level', code: 'character.levelsNotSequential', params: { expected: 2 } },
      { path: 'levels.1.classId', code: 'character.multiclassNotSupported' },
    ]);
  });

  it('sous-classe choisie trop tôt', () => {
    const draft = { levels: levels(2) };
    draft.levels[1] = { ...draft.levels[1]!, subclassId: 'champion' } as never;
    const { sheet, issues } = compute(draft);
    expect(sheet?.subclassId).toBeNull();
    expect(issues).toEqual([
      { path: 'levels.1.subclassId', code: 'character.subclassTooEarly', params: { level: 3 } },
    ]);
  });
});
