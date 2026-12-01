// Types de l'analyseur de notation de dés (docs/technique/des.md).

/** Portion de la saisie : index du premier caractère (à partir de 0) et longueur. */
export type Span = { index: number; length: number };

export type CompareOperator = '=' | '<' | '>' | '<=' | '>=';

/** Condition sur la face d'un dé : `>5`, `<=2`, `=1`. */
export type Compare = { operator: CompareOperator; value: number };

/** Un groupe de dés : `4d6kh3`, `d20adv`, `3d6!`, `2d6r<2`. */
export type DiceNode = {
  type: 'dice';
  /** Nombre de dés lancés (2 pour un avantage). */
  count: number;
  sides: number;
  /**
   * Dés gardés après le lancer. `dh`/`dl` et l'avantage sont ramenés à un `keep` :
   * `4d6dl1` = garder les 3 plus hauts, `d20adv` = `2d20kh1`.
   */
  keep: { highest: boolean; count: number } | null;
  /** Relance et ajout tant que la condition est remplie (par défaut : face maximale). */
  explode: Compare | null;
  /** Relance des dés qui remplissent la condition : jusqu'à ne plus la remplir, ou une seule fois. */
  reroll: { compare: Compare; once: boolean } | null;
  /** `adv` ou `dis` tel que saisi, pour l'affichage. */
  advantage: 'adv' | 'dis' | null;
  span: Span;
};

export type ConstantNode = { type: 'constant'; value: number; span: Span };

/** Référence du format des règles (`caster.mod.STR`), avec l'option `references`. */
export type ReferenceNode = { type: 'reference'; path: string[]; span: Span };

export type Term = { sign: 1 | -1; node: DiceNode | ConstantNode | ReferenceNode };

export type DiceExpression = {
  /** Saisie d'origine. */
  input: string;
  terms: Term[];
};

/** Codes d'erreur de saisie, documentés dans des.md §4. */
export const DICE_ERROR_CODES = [
  'empty',
  'tooLong',
  'unexpectedCharacter',
  'expectedTerm',
  'missingOperator',
  'doubleOperator',
  'trailingOperator',
  'missingSides',
  'zeroDice',
  'zeroSides',
  'tooManySides',
  'tooManyDice',
  'numberTooLarge',
  'missingModifierValue',
  'duplicateModifier',
  'conflictingModifiers',
  'keepTooMany',
  'keepNone',
  'dropAll',
  'advantageCount',
  'infiniteExplosion',
  'infiniteReroll',
  'neverMatches',
] as const;

export type DiceErrorCode = (typeof DICE_ERROR_CODES)[number];

/**
 * Erreur de saisie. L'interface affiche le message traduit d'après `code` et `params`
 * (ADR-0004 : le serveur renvoie des codes) ; `message` est le texte anglais par défaut.
 */
export type DiceError = {
  code: DiceErrorCode;
  /** Partie fautive de la saisie. Une longueur 0 désigne l'endroit où il manque quelque chose. */
  index: number;
  length: number;
  params: Record<string, string | number>;
  /** Saisie corrigée, quand une correction évidente existe. */
  suggestion: string | null;
  message: string;
};

export type ParseResult =
  { ok: true; expression: DiceExpression } | { ok: false; error: DiceError };

export type ParseOptions = {
  /** Accepte les références du format des règles (`caster.mod.STR`). Désactivé par défaut. */
  references?: boolean;
};
