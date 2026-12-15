import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  SKILL_IDS,
  SKILLS,
  type CharacterComputation,
  type CharacterSheetDto,
  type RollResult,
} from '@epiquest/shared';
import { diceExpression, ruleName, signed } from '../character-sheet.ts';
import { createAppI18n } from '../i18n.ts';
import CharacterSheet from './CharacterSheet.vue';
import RollLog from './RollLog.vue';

// Valeurs toutes différentes : chacune doit se retrouver à l'écran.
const sheet: CharacterSheetDto = {
  level: 5,
  classId: 'srd-2024_warlock',
  subclassId: 'srd-2024_fiend-patron',
  proficiencyBonus: 3,
  abilities: Object.fromEntries(
    ABILITIES.map((id, i) => [
      id,
      { score: 8 + i, modifier: i - 1, savingThrow: { bonus: i + 20, proficient: i === 5 } },
    ]),
  ) as CharacterSheetDto['abilities'],
  skills: Object.fromEntries(
    SKILL_IDS.map((id, i) => [
      id,
      {
        ability: SKILLS[id],
        bonus: i + 30,
        proficiency: id === 'stealth' ? 'expertise' : id === 'arcana' ? 'proficient' : 'none',
      },
    ]),
  ) as CharacterSheetDto['skills'],
  passivePerception: 61,
  initiative: 62,
  size: 'small',
  speedFt: 35,
  armorClass: {
    value: 63,
    base: 'armor',
    armorId: 'srd-2024_leather-armor',
    shieldId: 'srd-2024_shield',
  },
  hitPoints: { max: 64, hitDice: { die: 8, count: 5 } },
  spellcasting: {
    classId: 'srd-2024_warlock',
    ability: 'CHA',
    saveDc: 65,
    attackBonus: 66,
    slots: [4, 2, 0, 0, 0, 0, 0, 0, 0],
    pactMagic: { slots: 2, slotLevel: 3 },
    cantrips: 67,
    preparedSpells: 68,
  },
  carrying: { weightLb: 301, capacityLb: 302, dragLiftPushLb: 303, overCapacity: true },
};

const computation: CharacterComputation = {
  sheet,
  issues: [],
  choices: {
    size: null,
    backgroundBonuses: null,
    classSkills: null,
    subclass: null,
    abilityScoreImprovementLevels: [],
    nextLevel: 6,
  },
  complete: true,
};

const global = { plugins: [createAppI18n(), PrimeVue] };

function mountSheet(overrides: Partial<CharacterComputation> = {}) {
  return mount(CharacterSheet, {
    props: {
      draft: { speciesId: 'srd-2024_halfling', backgroundId: 'srd-2024_criminal' },
      computation: { ...computation, ...overrides },
    },
    global,
  });
}

type Sheet = ReturnType<typeof mountSheet>;
const buttonNamed = (wrapper: Sheet, text: RegExp) =>
  wrapper.findAll('button').find((b) => text.test(b.text().replace(/\s+/g, ' ')))!;

describe('CharacterSheet', () => {
  it('affiche toutes les valeurs du moteur, avec leur libellé', () => {
    const wrapper = mountSheet();
    const stats = Object.fromEntries(
      wrapper
        .findAll('dl > div')
        .map((row) => [row.get('dt').text(), row.get('dd').text().replace(/\s+/g, ' ')]),
    );
    expect(stats).toEqual({
      Class: 'Warlock',
      Level: '5',
      Subclass: 'Fiend Patron',
      Species: 'Halfling',
      Background: 'Criminal',
      Size: 'Small',
      'Armor Class': '63Leather Armor + Shield',
      'Hit Point maximum': '64',
      'Hit Dice': '5d8',
      Speed: '35 ft',
      'Proficiency Bonus': '+3',
      'Passive Perception': '61',
      'Spellcasting ability': 'Charisma',
      'Spell save DC': '65',
      Cantrips: '67',
      'Prepared spells': '68',
      'Level 1 slots': '4',
      'Level 2 slots': '2',
      'Pact Magic slots (level 3)': '2',
      'Weight carried': '301 lb',
      'Carrying capacity': '302 lb',
      'Drag, lift or push': '303 lb',
    });
    for (const id of ABILITIES) expect(wrapper.text()).toContain(String(sheet.abilities[id].score));
    // Initiative, dé de vie, attaque de sort, 6 tests, 6 sauvegardes, 18 compétences.
    expect(wrapper.findAll('button')).toHaveLength(3 + 12 + 18);
  });

  it('dit maîtrise, expertise et surcharge en toutes lettres', () => {
    const wrapper = mountSheet();
    expect(buttonNamed(wrapper, /^Stealth/).text()).toContain('Expertise');
    expect(buttonNamed(wrapper, /^Arcana/).text()).toContain('Proficient');
    expect(buttonNamed(wrapper, /^History/).text()).not.toContain('Proficient');
    expect(wrapper.text()).toContain('Over capacity');
  });

  it('demande le jet de la valeur choisie, avec avantage si demandé', async () => {
    const wrapper = mountSheet();
    await buttonNamed(wrapper, /^Acrobatics/).trigger('click');
    await wrapper.get('input[value="advantage"]').setValue();
    await buttonNamed(wrapper, /^Strength.*Check/).trigger('click');
    await buttonNamed(wrapper, /^Hit Die/).trigger('click');
    expect(wrapper.emitted('roll')).toEqual([
      [{ label: 'Acrobatics', expression: '1d20+30' }],
      [{ label: 'Strength check (Advantage)', expression: '1d20adv-1' }],
      // L'avantage ne concerne que les d20.
      [{ label: 'Hit Die', expression: '1d8+1' }],
    ]);
  });

  it('sans fiche calculable, affiche ce qu’il faut corriger', () => {
    const wrapper = mountSheet({
      sheet: null,
      issues: [{ path: 'levels', code: 'character.noLevels', message: 'dev only' }],
    });
    expect(wrapper.text()).toContain('Choose a class for level 1.');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });
});

describe('RollLog', () => {
  const result: RollResult = {
    expression: '1d20adv-1',
    total: 19,
    terms: [
      {
        type: 'dice',
        sign: 1,
        sides: 20,
        subtotal: 20,
        dice: [
          { faces: [4], rerolled: [], value: 4, kept: false },
          { faces: [20], rerolled: [], value: 20, kept: true },
        ],
      },
      { type: 'constant', sign: -1, value: 1 },
    ],
  };

  it('annonce le résultat, chaque dé et le 20 naturel dans une zone status', () => {
    const wrapper = mount(RollLog, {
      props: { entries: [{ id: 1, label: 'Stealth', result }], failure: null },
      global,
    });
    const status = wrapper.get('[role="status"]').text().replace(/\s+/g, ' ');
    expect(status).toContain('Stealth');
    expect(status).toContain('19');
    expect(status).toContain('d20: 4 (dropped), 20 · −1');
    expect(status).toContain('Natural 20');
  });

  it('garde la zone status avant le premier jet, et montre une erreur', () => {
    const wrapper = mount(RollLog, { props: { entries: [], failure: new Error('x') }, global });
    expect(wrapper.get('[role="status"]').text()).toBe('No roll yet.');
    expect(wrapper.get('[role="alert"]').text()).toContain("Can't reach the server");
  });
});

describe('mise en forme', () => {
  it('notation de dés, signe et noms du SRD', () => {
    expect(diceExpression(20, 0)).toBe('1d20');
    expect(diceExpression(20, 5, 'disadvantage')).toBe('1d20dis+5');
    expect(signed(-2)).toBe('−2');
    expect(signed(0)).toBe('+0');
    expect(ruleName('srd-2024_path-of-the-berserker')).toBe('Path of the Berserker');
  });
});
