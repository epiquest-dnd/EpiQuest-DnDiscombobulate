import { describe, expect, it } from 'vitest';
import { DICE_LIMITS, matchingFaces, parseDice } from './dice.parser.ts';
import {
  DICE_ERROR_CODES,
  type DiceError,
  type DiceErrorCode,
  type DiceExpression,
  type DiceNode,
  type ParseOptions,
} from './dice.types.ts';

// Analyseur de notation de dés : un test par élément de la grammaire (des.md §2)
// et un par code d'erreur (des.md §4).

function parse(input: string, options?: ParseOptions): DiceExpression {
  const result = parseDice(input, options);
  if (!result.ok) {
    throw new Error(`${input}: ${result.error.message}`);
  }
  return result.expression;
}

function dice(input: string): DiceNode {
  const node = parse(input).terms[0]?.node;
  if (node?.type !== 'dice') {
    throw new Error(`${input}: not a dice term`);
  }
  return node;
}

function error(input: string, options?: ParseOptions): DiceError {
  const result = parseDice(input, options);
  if (result.ok) {
    throw new Error(`${input}: expected an error`);
  }
  return result.error;
}

const plain = { keep: null, explode: null, reroll: null, advantage: null };

describe('grammaire', () => {
  it('lit un groupe de dés : nombre, « d », faces', () => {
    expect(dice('2d6')).toEqual({
      type: 'dice',
      count: 2,
      sides: 6,
      ...plain,
      span: { index: 0, length: 3 },
    });
  });

  it('lance un seul dé quand le nombre est omis', () => {
    expect(dice('d20')).toMatchObject({ count: 1, sides: 20 });
  });

  it('lit « d% » comme un dé à 100 faces', () => {
    expect(dice('d%')).toMatchObject({ count: 1, sides: 100 });
  });

  it('lit une constante seule', () => {
    expect(parse('7').terms).toEqual([
      { sign: 1, node: { type: 'constant', value: 7, span: { index: 0, length: 1 } } },
    ]);
  });

  it('additionne et soustrait plusieurs termes, avec leur signe', () => {
    const { terms } = parse('1d8+2d6-1+4');
    expect(terms.map((t) => [t.sign, t.node.type])).toEqual([
      [1, 'dice'],
      [1, 'dice'],
      [-1, 'constant'],
      [1, 'constant'],
    ]);
  });

  it('ignore la casse et les espaces autour des éléments', () => {
    const { terms } = parse('  2D6 KH1 +  3 ');
    expect(terms[0]?.node).toMatchObject({ count: 2, sides: 6, keep: { highest: true, count: 1 } });
    expect(terms[1]?.node).toMatchObject({ type: 'constant', value: 3 });
  });

  it('garde la saisie d’origine et la position de chaque terme', () => {
    const expression = parse('1d4 + 2');
    expect(expression.input).toBe('1d4 + 2');
    expect(expression.terms.map((t) => t.node.span)).toEqual([
      { index: 0, length: 3 },
      { index: 6, length: 1 },
    ]);
  });

  describe('garder et écarter', () => {
    it('kh : garde les plus hauts', () => {
      expect(dice('4d6kh3').keep).toEqual({ highest: true, count: 3 });
    });

    it('k : équivaut à kh', () => {
      expect(dice('4d6k3').keep).toEqual({ highest: true, count: 3 });
    });

    it('kl : garde les plus bas', () => {
      expect(dice('2d20kl1').keep).toEqual({ highest: false, count: 1 });
    });

    it('dl : écarter les plus bas revient à garder les plus hauts', () => {
      expect(dice('4d6dl1').keep).toEqual({ highest: true, count: 3 });
    });

    it('dh : écarter les plus hauts revient à garder les plus bas', () => {
      expect(dice('4d6dh1').keep).toEqual({ highest: false, count: 3 });
    });
  });

  describe('avantage et désavantage', () => {
    it('adv : lance 2d20 et garde le plus haut', () => {
      expect(dice('d20adv')).toMatchObject({
        count: 2,
        sides: 20,
        keep: { highest: true, count: 1 },
        advantage: 'adv',
      });
    });

    it('dis : lance 2d20 et garde le plus bas', () => {
      expect(dice('1d20dis')).toMatchObject({
        count: 2,
        keep: { highest: false, count: 1 },
        advantage: 'dis',
      });
    });
  });

  describe('dés explosifs', () => {
    it('! : explose sur la face maximale', () => {
      expect(dice('3d6!').explode).toEqual({ operator: '=', value: 6 });
    });

    it('! suivi d’une condition', () => {
      expect(dice('3d6!>5').explode).toEqual({ operator: '>', value: 5 });
      expect(dice('3d6!>=5').explode).toEqual({ operator: '>=', value: 5 });
      expect(dice('3d6!5').explode).toEqual({ operator: '=', value: 5 });
    });
  });

  describe('relances', () => {
    it('r : relance tant que la condition est remplie', () => {
      expect(dice('2d6r<2').reroll).toEqual({ compare: { operator: '<', value: 2 }, once: false });
    });

    it('ro : relance une seule fois', () => {
      expect(dice('2d6ro1').reroll).toEqual({ compare: { operator: '=', value: 1 }, once: true });
    });

    it('accepte tous les opérateurs de comparaison', () => {
      expect(dice('d6r<=2').reroll?.compare).toEqual({ operator: '<=', value: 2 });
      expect(dice('d6r=1').reroll?.compare).toEqual({ operator: '=', value: 1 });
      expect(dice('d6ro>5').reroll?.compare).toEqual({ operator: '>', value: 5 });
    });

    it('ro peut porter sur toutes les faces : une seule relance, le lancer se termine', () => {
      expect(dice('d6ro<=6').reroll?.once).toBe(true);
    });
  });

  it('combine plusieurs modificateurs sur un même groupe', () => {
    expect(dice('4d6r1!kh3')).toMatchObject({
      reroll: { compare: { operator: '=', value: 1 }, once: false },
      explode: { operator: '=', value: 6 },
      keep: { highest: true, count: 3 },
    });
  });

  describe('références (format des règles)', () => {
    it('lit une référence à côté des dés, avec l’option', () => {
      const { terms } = parse('caster.mod.STR + 1d6', { references: true });
      expect(terms[0]?.node).toEqual({
        type: 'reference',
        path: ['caster', 'mod', 'STR'],
        span: { index: 0, length: 14 },
      });
      expect(terms[1]?.node.type).toBe('dice');
    });

    it('refuse les références sans l’option', () => {
      expect(error('caster.mod.STR').code).toBe('unexpectedCharacter');
    });

    it('ne confond pas un dé avec une référence', () => {
      expect(parse('d6 + slot.level', { references: true }).terms.map((t) => t.node.type)).toEqual([
        'dice',
        'reference',
      ]);
    });
  });
});

// Saisie, code attendu, position (index à partir de 0) et longueur, suggestion.
const ERRORS: [string, DiceErrorCode, number, number, string | null][] = [
  ['', 'empty', 0, 0, null],
  ['   ', 'empty', 0, 0, null],
  ['2d6x', 'unexpectedCharacter', 3, 1, null],
  ['+3', 'expectedTerm', 0, 1, '3'],
  ['-3', 'expectedTerm', 0, 1, null],
  ['2d6 3', 'missingOperator', 4, 0, '2d6+3'],
  ['2 d6', 'missingOperator', 2, 0, '2d6'],
  ['2d6++3', 'doubleOperator', 4, 1, '2d6+3'],
  ['2d6+-3', 'doubleOperator', 4, 1, '2d6+3'],
  ['2d6+', 'trailingOperator', 3, 1, '2d6'],
  ['2d', 'missingSides', 2, 0, '2d6'],
  ['2d+3', 'missingSides', 2, 0, '2d6+3'],
  ['0d6', 'zeroDice', 0, 1, '1d6'],
  ['2d0', 'zeroSides', 2, 1, null],
  ['d1001', 'tooManySides', 1, 4, null],
  ['101d6', 'tooManyDice', 0, 3, null],
  ['60d6+50d6', 'tooManyDice', 0, 9, null],
  ['2d6+9999999', 'numberTooLarge', 4, 7, null],
  ['4d6kh', 'missingModifierValue', 5, 0, '4d6kh3'],
  ['4d6dl', 'missingModifierValue', 5, 0, '4d6dl1'],
  ['2d6r', 'missingModifierValue', 4, 0, '2d6r1'],
  ['2d6r<', 'missingModifierValue', 5, 0, '2d6r<2'],
  ['3d6!>=', 'missingModifierValue', 6, 0, '3d6!>=6'],
  ['2d6kh1kh1', 'duplicateModifier', 6, 3, '2d6kh1'],
  ['2d6!!', 'duplicateModifier', 4, 1, '2d6!'],
  ['d20adv kh1', 'conflictingModifiers', 7, 3, 'd20adv'],
  ['4d6kh3dl1', 'conflictingModifiers', 6, 3, '4d6kh3'],
  ['4d6kh5', 'keepTooMany', 3, 3, null],
  ['4d6kh0', 'keepNone', 3, 3, null],
  ['4d6dl4', 'dropAll', 3, 3, null],
  ['2d20adv', 'advantageCount', 0, 7, 'd20adv'],
  ['1d1!', 'infiniteExplosion', 3, 1, null],
  ['d6!>0', 'infiniteExplosion', 2, 3, null],
  ['d6r<=6', 'infiniteReroll', 2, 4, null],
  ['1d6r7', 'neverMatches', 3, 2, null],
  ['d6!>6', 'neverMatches', 2, 3, null],
];

describe('erreurs de saisie', () => {
  it.each(ERRORS)('%j → %s', (input, code, index, length, suggestion) => {
    expect(error(input)).toMatchObject({ code, index, length, suggestion });
  });

  it('couvre chaque code d’erreur', () => {
    const tested = new Set(ERRORS.map(([, code]) => code));
    tested.add('tooLong'); // test dédié ci-dessous
    expect([...DICE_ERROR_CODES].filter((code) => !tested.has(code))).toEqual([]);
  });

  it('refuse une saisie trop longue, avant de l’analyser', () => {
    const input = `${'1+'.repeat(DICE_LIMITS.maxLength)}1`;
    expect(error(input)).toMatchObject({
      code: 'tooLong',
      index: DICE_LIMITS.maxLength,
      params: { max: DICE_LIMITS.maxLength },
    });
  });

  it('accepte exactement les limites', () => {
    expect(parseDice(`${DICE_LIMITS.maxDice}d${DICE_LIMITS.maxSides}`).ok).toBe(true);
    expect(parseDice('50d6+50d6').ok).toBe(true);
  });

  it('compte les deux dés d’un avantage dans la limite', () => {
    expect(error('99d6+d20adv')).toMatchObject({ code: 'tooManyDice', params: { count: 101 } });
  });

  it('donne un message lisible avec la position comptée à partir de 1', () => {
    expect(error('2d6++3').message).toBe('Two operators in a row at position 5.');
    expect(error('2d').message).toBe(
      'Missing the number of sides after "d" at position 3. Example: 2d6.',
    );
    expect(error('4d6kh5')).toMatchObject({
      params: { keep: 5, count: 4 },
      message: 'Cannot keep 5 dice out of 4 rolled.',
    });
  });

  it('propose une suggestion qui s’analyse sans erreur', () => {
    for (const [input, , , , suggestion] of ERRORS) {
      if (suggestion !== null) {
        expect(parseDice(suggestion).ok, `${input} → ${suggestion}`).toBe(true);
      }
    }
  });
});

describe('matchingFaces', () => {
  it('compte les faces qui remplissent une condition', () => {
    expect(matchingFaces({ operator: '=', value: 6 }, 6)).toBe(1);
    expect(matchingFaces({ operator: '=', value: 7 }, 6)).toBe(0);
    expect(matchingFaces({ operator: '<', value: 3 }, 6)).toBe(2);
    expect(matchingFaces({ operator: '<=', value: 3 }, 6)).toBe(3);
    expect(matchingFaces({ operator: '>', value: 4 }, 6)).toBe(2);
    expect(matchingFaces({ operator: '>=', value: 4 }, 6)).toBe(3);
    expect(matchingFaces({ operator: '>', value: 0 }, 6)).toBe(6);
    expect(matchingFaces({ operator: '<', value: 1 }, 6)).toBe(0);
  });
});
