import { describe, expect, it } from 'vitest';
import { InvalidExpressionError, RollsService } from './rolls.service.ts';

// Tests statistiques du générateur réel (des.md §7). Seuils du khi-deux très larges (probabilité
// d'échec par hasard sous 1 sur un million) : un échec signale un vrai biais.

const ROLLS = 100_000;
const service = new RollsService();

function chiSquare(observed: Map<number, number>, expected: Map<number, number>) {
  let sum = 0;
  for (const [value, probability] of expected) {
    const count = probability * ROLLS;
    sum += ((observed.get(value) ?? 0) - count) ** 2 / count;
  }
  return sum;
}

function sample(expression: string) {
  const counts = new Map<number, number>();
  for (let i = 0; i < ROLLS; i++) {
    const { total } = service.roll(expression);
    counts.set(total, (counts.get(total) ?? 0) + 1);
  }
  return counts;
}

describe('distribution des jets', () => {
  it('d20 : uniforme de 1 à 20', () => {
    const observed = sample('d20');
    expect([...observed.keys()].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    const expected = new Map(Array.from({ length: 20 }, (_, i) => [i + 1, 1 / 20]));
    expect(chiSquare(observed, expected)).toBeLessThan(70); // 19 degrés de liberté
  });

  it('4d6kh3 : distribution exacte des 1296 combinaisons', () => {
    const expected = new Map<number, number>();
    for (let n = 0; n < 6 ** 4; n++) {
      const dice = [0, 1, 2, 3].map((i) => (Math.floor(n / 6 ** i) % 6) + 1);
      const total = dice.reduce((a, b) => a + b, 0) - Math.min(...dice);
      expected.set(total, (expected.get(total) ?? 0) + 1 / 6 ** 4);
    }
    const observed = sample('4d6kh3');
    expect([...observed.keys()].every((total) => expected.has(total))).toBe(true);
    expect(chiSquare(observed, expected)).toBeLessThan(62); // 15 degrés de liberté
  });
});

describe('expression invalide', () => {
  it('lève une erreur avec le détail de l’analyseur', () => {
    expect(() => service.roll('2d')).toThrow(InvalidExpressionError);
  });
});
