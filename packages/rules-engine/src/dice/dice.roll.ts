import type { DieResult, RollResult, RollTerm } from '@epiquest/shared';
import { DICE_LIMITS } from './dice.parser.ts';
import type { Compare, DiceExpression, DiceNode } from './dice.types.ts';

// Lancer d'une expression de dés déjà analysée (docs/technique/des.md §5).
// Le générateur est reçu en paramètre : sûr en production (côté serveur), à graine dans les tests.

/** Tire un entier uniforme entre 1 et `sides`, bornes comprises. */
export type RollDie = (sides: number) => number;

export function rollDice(expression: DiceExpression, rollDie: RollDie): RollResult {
  let total = 0;
  const terms = expression.terms.map(({ sign, node }): RollTerm => {
    if (node.type === 'reference') {
      throw new Error(`Unresolved reference in dice expression: ${node.path.join('.')}`);
    }
    if (node.type === 'constant') {
      total += sign * node.value;
      return { type: 'constant', sign, value: node.value };
    }
    const dice = rollGroup(node, rollDie);
    const subtotal = dice.reduce((sum, die) => sum + (die.kept ? die.value : 0), 0);
    total += sign * subtotal;
    return { type: 'dice', sign, sides: node.sides, dice, subtotal };
  });
  return { expression: expression.input.trim(), terms, total };
}

function rollGroup(node: DiceNode, rollDie: RollDie): DieResult[] {
  const dice = Array.from({ length: node.count }, () => rollOne(node, rollDie));
  if (node.keep) {
    const { highest, count } = node.keep;
    // À valeur égale, le premier lancé est gardé : le tri de JavaScript est stable.
    const ranked = [...dice].sort((a, b) => (highest ? b.value - a.value : a.value - b.value));
    for (const die of ranked.slice(count)) die.kept = false;
  }
  return dice;
}

function rollOne({ sides, reroll, explode }: DiceNode, rollDie: RollDie): DieResult {
  const faces: number[] = [];
  const rerolled: number[] = [];

  const nextFace = () => {
    let face = rollDie(sides);
    const max = reroll?.once ? 1 : DICE_LIMITS.maxRerolls;
    for (let i = 0; reroll && i < max && matches(reroll.compare, face); i++) {
      rerolled.push(face);
      face = rollDie(sides);
    }
    return face;
  };

  faces.push(nextFace());
  while (explode && matches(explode, faces.at(-1)!) && faces.length <= DICE_LIMITS.maxExplosions) {
    faces.push(nextFace());
  }
  return { faces, rerolled, value: faces.reduce((sum, face) => sum + face, 0), kept: true };
}

function matches({ operator, value }: Compare, face: number) {
  switch (operator) {
    case '=':
      return face === value;
    case '<':
      return face < value;
    case '<=':
      return face <= value;
    case '>':
      return face > value;
    case '>=':
      return face >= value;
  }
}
