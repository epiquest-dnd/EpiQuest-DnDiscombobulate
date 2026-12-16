import { describe, expect, it } from 'vitest';
import { DICE_LIMITS, parseDice } from './dice.parser.ts';
import { rollDice, type RollDie } from './dice.roll.ts';

/** Générateur qui rend les faces données, dans l'ordre. */
function scripted(...faces: number[]): RollDie {
  return () => {
    const face = faces.shift();
    if (face === undefined) throw new Error('no more scripted faces');
    return face;
  };
}

function roll(input: string, rollDie: RollDie) {
  const parsed = parseDice(input);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return rollDice(parsed.expression, rollDie);
}

const diceOf = (result: ReturnType<typeof roll>, index = 0) => {
  const term = result.terms[index];
  if (term?.type !== 'dice') throw new Error('not a dice term');
  return term.dice;
};

describe('rollDice', () => {
  it('additionne les dés et les constantes, avec leur signe', () => {
    const result = roll('2d6+3-1d4', scripted(2, 5, 4));
    expect(result).toEqual({
      expression: '2d6+3-1d4',
      terms: [
        {
          type: 'dice',
          sign: 1,
          sides: 6,
          subtotal: 7,
          dice: [
            { faces: [2], rerolled: [], value: 2, kept: true },
            { faces: [5], rerolled: [], value: 5, kept: true },
          ],
        },
        { type: 'constant', sign: 1, value: 3 },
        {
          type: 'dice',
          sign: -1,
          sides: 4,
          subtotal: 4,
          dice: [{ faces: [4], rerolled: [], value: 4, kept: true }],
        },
      ],
      total: 6,
    });
  });

  it('garde les plus hauts et montre les dés écartés, dans l’ordre du lancer', () => {
    const result = roll('4d6kh3', scripted(3, 1, 6, 3));
    expect(diceOf(result).map((d) => d.kept)).toEqual([true, false, true, true]);
    expect(result.total).toBe(12);
  });

  it('avantage et désavantage : deux dés, un seul compte', () => {
    expect(roll('d20adv+5', scripted(4, 17)).total).toBe(22);
    expect(roll('d20dis+5', scripted(4, 17)).total).toBe(9);
    expect(diceOf(roll('d20adv', scripted(8, 8))).filter((d) => d.kept)).toHaveLength(1);
  });

  it('explosion : le dé relancé s’ajoute au même dé', () => {
    const result = roll('2d6!', scripted(6, 6, 2, 3));
    expect(diceOf(result).map((d) => d.faces)).toEqual([[6, 6, 2], [3]]);
    expect(result.total).toBe(17);
  });

  it('limite les explosions et les relances par dé', () => {
    const exploding = diceOf(roll('1d6!', () => 6))[0];
    expect(exploding?.faces).toHaveLength(DICE_LIMITS.maxExplosions + 1);
    const rerolling = diceOf(roll('1d6r1', () => 1))[0];
    expect(rerolling?.rerolled).toHaveLength(DICE_LIMITS.maxRerolls);
  });

  it('relances : tant que la condition tient (r), ou une seule fois (ro)', () => {
    expect(diceOf(roll('1d6r<3', scripted(1, 2, 5)))[0]).toEqual({
      faces: [5],
      rerolled: [1, 2],
      value: 5,
      kept: true,
    });
    expect(diceOf(roll('1d6ro1', scripted(1, 1)))[0]).toMatchObject({ faces: [1], rerolled: [1] });
  });
});
