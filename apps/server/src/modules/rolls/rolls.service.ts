import { randomInt } from 'node:crypto';
import { parseDice, rollDice, type DiceError, type RollDie } from '@epiquest/rules-engine';
import type { RollResult } from '@epiquest/shared';

/** Générateur sûr du système ; `randomInt` rejette les tirages hors plage, donc sans biais. */
export const secureRollDie: RollDie = (sides) => randomInt(1, sides + 1);

export class InvalidExpressionError extends Error {
  readonly detail: DiceError;

  constructor(detail: DiceError) {
    super(detail.message);
    this.name = 'InvalidExpressionError';
    this.detail = detail;
  }
}

export class RollsService {
  private readonly rollDie: RollDie;

  constructor(rollDie: RollDie = secureRollDie) {
    this.rollDie = rollDie;
  }

  roll(expression: string): RollResult {
    const parsed = parseDice(expression);
    if (!parsed.ok) {
      throw new InvalidExpressionError(parsed.error);
    }
    return rollDice(parsed.expression, this.rollDie);
  }
}
