// Mise en forme des valeurs de la fiche de personnage. Aucun calcul de règles ici : toutes les
// valeurs viennent du moteur, côté serveur (ADR-0003).

export const ROLL_MODES = ['normal', 'advantage', 'disadvantage'] as const;
export type RollMode = (typeof ROLL_MODES)[number];

const MODE_SUFFIX: Record<RollMode, string> = { normal: '', advantage: 'adv', disadvantage: 'dis' };

/** Bonus affiché avec son signe, et un vrai signe moins : « +5 », « −1 ». */
export function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

/** Notation envoyée au serveur : `1d20adv+5`, `1d10-1`, `1d20`. */
export function diceExpression(sides: number, modifier: number, mode: RollMode = 'normal'): string {
  const bonus = modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : `${modifier}`;
  return `1d${sides}${MODE_SUFFIX[mode]}${bonus}`;
}

const SMALL_WORDS = new Set(['of', 'the', 'and', 'a', 'in']);

/**
 * Nom lisible tiré de la clé du SRD : `srd-2024_path-of-the-berserker` → « Path of the Berserker ».
 * En attendant que l'API renvoie les textes de rules.rule_text.
 */
export function ruleName(id: string): string {
  return id
    .slice(id.indexOf('_') + 1)
    .split('-')
    .map((word, i) =>
      i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}
