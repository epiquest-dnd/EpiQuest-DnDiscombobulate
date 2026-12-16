import type {
  Compare,
  CompareOperator,
  ConstantNode,
  DiceError,
  DiceErrorCode,
  DiceExpression,
  DiceNode,
  ParseOptions,
  ParseResult,
  ReferenceNode,
  Span,
  Term,
} from './dice.types.ts';

// Analyseur de notation de dés (docs/technique/des.md, grammaire §2).
// Descente récursive caractère par caractère : chaque erreur connaît sa position exacte.
// Insensible à la casse ; les espaces séparent les éléments et sont ignorés autour d'eux.

/** Limites anti-abus (des.md §3). `maxExplosions` et `maxRerolls` (par dé) s'appliquent au lancer. */
export const DICE_LIMITS = {
  maxLength: 200,
  maxDice: 100,
  maxSides: 1000,
  maxNumber: 1_000_000,
  maxExplosions: 20,
  maxRerolls: 100,
} as const;

export function parseDice(input: string, options: ParseOptions = {}): ParseResult {
  try {
    return { ok: true, expression: new Parser(input, options).parse() };
  } catch (err) {
    if (err instanceof ParseFailure) {
      return { ok: false, error: err.error };
    }
    throw err;
  }
}

class ParseFailure extends Error {
  readonly error: DiceError;

  constructor(error: DiceError) {
    super(error.message);
    this.error = error;
  }
}

type Modifier =
  | { kind: 'keep'; highest: boolean; count: number; text: string; span: Span }
  | { kind: 'drop'; highest: boolean; count: number; text: string; span: Span }
  | { kind: 'advantage'; value: 'adv' | 'dis'; text: string; span: Span }
  | { kind: 'explode'; compare: Compare | null; text: string; span: Span }
  | { kind: 'reroll'; once: boolean; compare: Compare; text: string; span: Span };

// Garder, écarter et l'avantage choisissent tous les dés conservés : un seul par groupe.
const CATEGORY = {
  keep: 'selection',
  drop: 'selection',
  advantage: 'selection',
  explode: 'explode',
  reroll: 'reroll',
} as const;

const REFERENCE = /[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+/y;

class Parser {
  private readonly input: string;
  private readonly options: ParseOptions;
  private pos = 0;
  private totalDice = 0;

  constructor(input: string, options: ParseOptions) {
    this.input = input;
    this.options = options;
  }

  parse(): DiceExpression {
    const { input } = this;
    if (input.length > DICE_LIMITS.maxLength) {
      this.fail('tooLong', DICE_LIMITS.maxLength, input.length - DICE_LIMITS.maxLength, {
        max: DICE_LIMITS.maxLength,
      });
    }
    this.skipSpaces();
    if (this.atEnd()) {
      this.fail('empty', 0, 0);
    }

    const terms: Term[] = [];
    let sign: 1 | -1 = 1;
    for (;;) {
      terms.push({ sign, node: this.term() });
      this.skipSpaces();
      if (this.atEnd()) break;

      const char = this.peek();
      if (char === '+' || char === '-') {
        const operatorIndex = this.pos;
        this.pos++;
        this.skipSpaces();
        if (this.atEnd()) {
          this.fail(
            'trailingOperator',
            operatorIndex,
            1,
            { operator: char },
            {
              suggestion: input.slice(0, operatorIndex).trimEnd(),
            },
          );
        }
        const next = this.peek();
        if (next === '+' || next === '-') {
          this.fail(
            'doubleOperator',
            this.pos,
            1,
            { operator: next },
            {
              suggestion: input.slice(0, this.pos) + input.slice(this.pos + 1),
            },
          );
        }
        sign = char === '+' ? 1 : -1;
        continue;
      }

      if (this.startsTerm()) {
        const before = input.slice(0, this.pos).trimEnd();
        const after = input.slice(this.pos);
        const previous = terms.at(-1)?.node;
        // « 2 d6 » : un nombre séparé de son « d » par une espace, on recolle les deux.
        const joined = previous?.type === 'constant' && /^d/i.test(after);
        this.fail(
          'missingOperator',
          this.pos,
          0,
          {},
          {
            suggestion: joined ? before + after : `${before}+${after}`,
          },
        );
      }
      this.fail('unexpectedCharacter', this.pos, 1, { character: char });
    }

    if (this.totalDice > DICE_LIMITS.maxDice) {
      this.fail('tooManyDice', 0, input.length, {
        max: DICE_LIMITS.maxDice,
        count: this.totalDice,
      });
    }
    return { input, terms };
  }

  // term = dice | integer | reference
  private term(): DiceNode | ConstantNode | ReferenceNode {
    const start = this.pos;
    if (this.options.references) {
      REFERENCE.lastIndex = start;
      const match = REFERENCE.exec(this.input);
      if (match) {
        this.pos += match[0].length;
        return { type: 'reference', path: match[0].split('.'), span: this.span(start) };
      }
    }
    if (this.isDigit()) {
      const value = this.integer();
      if (this.peekLower() === 'd') {
        return this.dice(value, start);
      }
      return { type: 'constant', value, span: this.span(start) };
    }
    if (this.peekLower() === 'd') {
      return this.dice(null, start);
    }
    const char = this.peek();
    if (char === '+' || char === '-') {
      // « +3 » ou « -2 » en début d'expression : pas d'opérateur sans terme à gauche.
      this.fail(
        'expectedTerm',
        start,
        1,
        { found: char },
        {
          suggestion:
            char === '+' ? this.input.slice(0, start) + this.input.slice(start + 1) : null,
        },
      );
    }
    this.fail('unexpectedCharacter', start, 1, { character: char });
  }

  // dice = [ integer ] , "d" , sides , { modifier }
  private dice(explicitCount: number | null, start: number): DiceNode {
    const dIndex = this.pos;
    this.pos++;

    let sides: number;
    const sidesStart = this.pos;
    if (this.peek() === '%') {
      this.pos++;
      sides = 100;
    } else if (this.isDigit()) {
      sides = this.integer();
    } else {
      this.fail('missingSides', this.pos, 0, {}, { suggestion: this.insertAt(this.pos, '6') });
    }
    const sidesSpan = this.span(sidesStart);

    if (explicitCount === 0) {
      this.fail(
        'zeroDice',
        start,
        dIndex - start,
        {},
        {
          suggestion: this.replace({ index: start, length: dIndex - start }, '1'),
        },
      );
    }
    if (sides === 0) {
      this.fail('zeroSides', sidesSpan.index, sidesSpan.length);
    }
    if (sides > DICE_LIMITS.maxSides) {
      this.fail('tooManySides', sidesSpan.index, sidesSpan.length, {
        max: DICE_LIMITS.maxSides,
        sides,
      });
    }
    let count = explicitCount ?? 1;
    if (count > DICE_LIMITS.maxDice) {
      this.fail('tooManyDice', start, dIndex - start, { max: DICE_LIMITS.maxDice, count });
    }

    const modifiers = this.modifiers(count, sides);
    const node: DiceNode = {
      type: 'dice',
      count,
      sides,
      keep: null,
      explode: null,
      reroll: null,
      advantage: null,
      span: { index: start, length: 0 },
    };

    for (const modifier of modifiers) {
      switch (modifier.kind) {
        case 'keep':
          if (modifier.count === 0) {
            this.fail('keepNone', modifier.span.index, modifier.span.length);
          }
          if (modifier.count > count) {
            this.fail('keepTooMany', modifier.span.index, modifier.span.length, {
              keep: modifier.count,
              count,
            });
          }
          node.keep = { highest: modifier.highest, count: modifier.count };
          break;
        case 'drop':
          if (modifier.count >= count) {
            this.fail('dropAll', modifier.span.index, modifier.span.length, {
              drop: modifier.count,
              count,
            });
          }
          // Écarter les n plus bas = garder les (count - n) plus hauts.
          node.keep = { highest: !modifier.highest, count: count - modifier.count };
          break;
        case 'advantage':
          if (explicitCount !== null && explicitCount !== 1) {
            this.fail(
              'advantageCount',
              start,
              modifier.span.index - start + modifier.span.length,
              {
                count: explicitCount,
              },
              {
                suggestion: this.replace({ index: start, length: dIndex - start }, ''),
              },
            );
          }
          count = 2;
          node.count = 2;
          node.keep = { highest: modifier.value === 'adv', count: 1 };
          node.advantage = modifier.value;
          break;
        case 'explode': {
          // `!` seul : explose sur la face maximale.
          const compare = modifier.compare ?? { operator: '=', value: sides };
          const matched = matchingFaces(compare, sides);
          if (matched === sides) {
            this.fail('infiniteExplosion', modifier.span.index, modifier.span.length, { sides });
          }
          if (matched === 0) {
            this.fail('neverMatches', modifier.span.index, modifier.span.length, { sides });
          }
          node.explode = compare;
          break;
        }
        case 'reroll': {
          const matched = matchingFaces(modifier.compare, sides);
          if (matched === sides && !modifier.once) {
            this.fail('infiniteReroll', modifier.span.index, modifier.span.length, { sides });
          }
          if (matched === 0) {
            this.fail('neverMatches', modifier.span.index, modifier.span.length, { sides });
          }
          node.reroll = { compare: modifier.compare, once: modifier.once };
          break;
        }
      }
    }

    this.totalDice += node.count;
    node.span = this.span(start);
    return node;
  }

  // { modifier }, chacun précédé d'espaces facultatives.
  private modifiers(count: number, sides: number): Modifier[] {
    const modifiers: Modifier[] = [];
    const seen = new Map<string, Modifier>();
    for (;;) {
      const save = this.pos;
      this.skipSpaces();
      const modifier = this.modifier(count, sides);
      if (!modifier) {
        this.pos = save;
        return modifiers;
      }
      const category = CATEGORY[modifier.kind];
      const previous = seen.get(category);
      if (previous) {
        const removed =
          this.input.slice(0, modifier.span.index) +
          this.input.slice(modifier.span.index + modifier.span.length);
        if (previous.kind === modifier.kind) {
          this.fail(
            'duplicateModifier',
            modifier.span.index,
            modifier.span.length,
            {
              modifier: modifier.text,
            },
            { suggestion: removed },
          );
        }
        this.fail(
          'conflictingModifiers',
          modifier.span.index,
          modifier.span.length,
          {
            first: previous.text,
            second: modifier.text,
          },
          { suggestion: removed },
        );
      }
      seen.set(category, modifier);
      modifiers.push(modifier);
    }
  }

  // modifier = keep | drop | explode | reroll | advantage
  private modifier(count: number, sides: number): Modifier | null {
    const start = this.pos;
    const rest = this.input.slice(start, start + 3).toLowerCase();

    if (rest === 'adv' || rest === 'dis') {
      this.pos += 3;
      return { kind: 'advantage', value: rest, text: rest, span: this.span(start) };
    }
    const keep = /^k[hl]?/.exec(rest)?.[0];
    const drop = /^d[hl]/.exec(rest)?.[0];
    if (keep || drop) {
      const token = (keep ?? drop)!;
      this.pos += token.length;
      if (!this.isDigit()) {
        // Valeur par défaut proposée : garder tous les dés sauf un, ou en écarter un.
        const fallback = keep ? Math.max(count - 1, 1) : 1;
        this.fail(
          'missingModifierValue',
          this.pos,
          0,
          { modifier: token },
          {
            suggestion: this.insertAt(this.pos, String(fallback)),
          },
        );
      }
      const value = this.integer();
      const text = this.input.slice(start, this.pos).toLowerCase();
      // `k` = `kh` ; pour `drop`, `highest` désigne les dés écartés (`dh` : les plus hauts).
      return keep
        ? { kind: 'keep', highest: token !== 'kl', count: value, text, span: this.span(start) }
        : { kind: 'drop', highest: token === 'dh', count: value, text, span: this.span(start) };
    }
    if (rest.startsWith('r')) {
      const once = rest.startsWith('ro');
      this.pos += once ? 2 : 1;
      const compare = this.compare(sides);
      if (!compare) {
        this.fail(
          'missingModifierValue',
          this.pos,
          0,
          { modifier: once ? 'ro' : 'r' },
          {
            suggestion: this.insertAt(this.pos, '1'),
          },
        );
      }
      const text = this.input.slice(start, this.pos).toLowerCase();
      return { kind: 'reroll', once, compare, text, span: this.span(start) };
    }
    if (rest.startsWith('!')) {
      this.pos++;
      const compare = this.compare(sides);
      const text = this.input.slice(start, this.pos);
      return { kind: 'explode', compare, text, span: this.span(start) };
    }
    return null;
  }

  // compare = [ "<" | ">" | "<=" | ">=" | "=" ] , integer
  private compare(sides: number): Compare | null {
    const operator = /^(<=|>=|<|>|=)/.exec(this.input.slice(this.pos, this.pos + 2))?.[0] as
      CompareOperator | undefined;
    if (operator) {
      this.pos += operator.length;
      if (!this.isDigit()) {
        this.fail(
          'missingModifierValue',
          this.pos,
          0,
          { modifier: operator },
          {
            suggestion: this.insertAt(this.pos, String(oneFace(operator, sides))),
          },
        );
      }
    } else if (!this.isDigit()) {
      return null;
    }
    return { operator: operator ?? '=', value: this.integer() };
  }

  private integer(): number {
    const start = this.pos;
    while (this.isDigit()) this.pos++;
    const digits = this.input.slice(start, this.pos);
    const value = Number(digits);
    if (value > DICE_LIMITS.maxNumber) {
      this.fail('numberTooLarge', start, digits.length, { max: DICE_LIMITS.maxNumber });
    }
    return value;
  }

  private startsTerm() {
    const char = this.peek();
    return (
      this.isDigit() ||
      char.toLowerCase() === 'd' ||
      (this.options.references === true && /[A-Za-z_]/.test(char))
    );
  }

  private skipSpaces() {
    while (/\s/.test(this.peek())) this.pos++;
  }

  private atEnd() {
    return this.pos >= this.input.length;
  }

  private peek() {
    return this.input[this.pos] ?? '';
  }

  private peekLower() {
    return this.peek().toLowerCase();
  }

  private isDigit() {
    const char = this.peek();
    return char >= '0' && char <= '9';
  }

  private span(start: number): Span {
    return { index: start, length: this.pos - start };
  }

  private insertAt(index: number, text: string) {
    return this.input.slice(0, index) + text + this.input.slice(index);
  }

  private replace(span: Span, text: string) {
    return this.input.slice(0, span.index) + text + this.input.slice(span.index + span.length);
  }

  private fail(
    code: DiceErrorCode,
    index: number,
    length: number,
    params: Record<string, string | number> = {},
    { suggestion = null }: { suggestion?: string | null } = {},
  ): never {
    throw new ParseFailure({
      code,
      index,
      length,
      params,
      // Une correction qui retire un modificateur peut laisser une espace en bout de saisie.
      suggestion: suggestion?.trim() ?? null,
      message: diceErrorMessage(code, index, params),
    });
  }
}

/** Valeur proposée après un opérateur seul (`r<`, `!>=`) : une seule face remplit la condition. */
function oneFace(operator: CompareOperator, sides: number) {
  switch (operator) {
    case '<':
      return 2;
    case '>':
      return sides - 1;
    case '>=':
      return sides;
    default:
      return 1;
  }
}

/** Nombre de faces de 1 à `sides` qui remplissent la condition. */
export function matchingFaces(compare: Compare, sides: number) {
  const { operator, value } = compare;
  const clamp = (n: number) => Math.max(0, Math.min(sides, n));
  switch (operator) {
    case '=':
      return value >= 1 && value <= sides ? 1 : 0;
    case '<':
      return clamp(value - 1);
    case '<=':
      return clamp(value);
    case '>':
      return clamp(sides - value);
    case '>=':
      return clamp(sides - value + 1);
  }
}

/** Message anglais par défaut (journaux, API) ; l'interface traduit d'après le code. */
export function diceErrorMessage(
  code: DiceErrorCode,
  index: number,
  params: Record<string, string | number>,
): string {
  const at = `at position ${index + 1}`;
  switch (code) {
    case 'empty':
      return 'The expression is empty. Example: 2d6+3.';
    case 'tooLong':
      return `The expression is too long (${params.max} characters maximum).`;
    case 'unexpectedCharacter':
      return `Unexpected character "${params.character}" ${at}.`;
    case 'expectedTerm':
      return `Expected a number or dice before "${params.found}" ${at}.`;
    case 'missingOperator':
      return `Missing "+" or "-" ${at}.`;
    case 'doubleOperator':
      return `Two operators in a row ${at}.`;
    case 'trailingOperator':
      return `The expression ends with "${params.operator}": add a number or dice after it.`;
    case 'missingSides':
      return `Missing the number of sides after "d" ${at}. Example: 2d6.`;
    case 'zeroDice':
      return 'At least one die must be rolled.';
    case 'zeroSides':
      return `A die must have at least one side (${at}).`;
    case 'tooManySides':
      return `A die can have at most ${params.max} sides, got ${params.sides}.`;
    case 'tooManyDice':
      return `At most ${params.max} dice can be rolled at once, got ${params.count}.`;
    case 'numberTooLarge':
      return `Number too large ${at} (${params.max} maximum).`;
    case 'missingModifierValue':
      return `Missing a number after "${params.modifier}" ${at}.`;
    case 'duplicateModifier':
      return `"${params.modifier}" is used twice on the same dice (${at}).`;
    case 'conflictingModifiers':
      return `"${params.second}" cannot be combined with "${params.first}" on the same dice (${at}).`;
    case 'keepTooMany':
      return `Cannot keep ${params.keep} dice out of ${params.count} rolled.`;
    case 'keepNone':
      return 'At least one die must be kept.';
    case 'dropAll':
      return `Cannot drop ${params.drop} dice out of ${params.count} rolled: at least one must be kept.`;
    case 'advantageCount':
      return `Advantage and disadvantage apply to a single die (e.g. d20adv), not ${params.count}.`;
    case 'infiniteExplosion':
      return `Every face of a d${params.sides} would explode: the roll would never end.`;
    case 'infiniteReroll':
      return `Every face of a d${params.sides} would be rerolled: the roll would never end.`;
    case 'neverMatches':
      return `No face of a d${params.sides} matches this condition (${at}).`;
  }
}
