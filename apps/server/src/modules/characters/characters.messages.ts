import type { FieldError } from '@epiquest/shared';

// Messages anglais des problèmes de brouillon (docs/technique/moteur-de-regles.md §3).
// Pour les développeurs qui lisent la réponse : l'interface affiche la traduction du code.

type Params = NonNullable<FieldError['params']>;

const MESSAGES: Record<string, (params: Params) => string> = {
  'character.noLevels': () => 'Choose a class for level 1.',
  'character.levelsNotSequential': (p) =>
    `Levels must follow each other: expected level ${p.expected}.`,
  'character.multiclassNotSupported': () => 'Multiclassing is not supported: keep the same class.',
  'character.unknownClass': (p) => `Unknown class "${p.id}".`,
  'character.unknownSubclass': (p) => `Unknown subclass "${p.id}".`,
  'character.unknownSpecies': (p) => `Unknown species "${p.id}".`,
  'character.unknownBackground': (p) => `Unknown background "${p.id}".`,
  'character.unknownFeat': (p) => `Unknown feat "${p.id}".`,
  'character.unknownItem': (p) => `Unknown item "${p.id}".`,
  'character.subclassOfOtherClass': (p) => `Subclass "${p.id}" belongs to another class.`,
  'character.subclassTooEarly': (p) => `The subclass is chosen at level ${p.level}.`,
  'character.missingAbility': () => 'Missing ability score.',
  'character.backgroundRequired': () => 'Choose a background before its ability score bonuses.',
  'character.backgroundBonusNotAllowed': (p) => `This background only raises ${p.allowed}.`,
  'character.invalidBackgroundBonuses': () =>
    'Background bonuses are +2 and +1, or +1 to three abilities.',
  'character.invalidAbilityIncrease': () => 'An ability score increase is +2, or +1 and +1.',
  'character.abilityAboveMaximum': (p) => `An increase cannot raise a score above ${p.max}.`,
  'character.expertiseWithoutProficiency': (p) => `Expertise requires proficiency in ${p.skill}.`,
  'character.missingHpRoll': () => 'Roll the Hit Die for this level, or use the average.',
  'character.hpRollOutOfRange': (p) => `A Hit Die roll is at most ${p.max}.`,
  'character.severalArmors': () => 'Only one armor can be worn.',
  'character.severalShields': () => 'Only one shield can be wielded.',
  'character.tooManyAttunedItems': (p) => `At most ${p.max} items can be attuned.`,
  'character.sizeNotAvailable': (p) => `Sizes available for this species: ${p.allowed}.`,
};

export function issueMessage({ code, params = {} }: FieldError): string {
  return MESSAGES[code]?.(params) ?? code;
}

/** Codes connus, pour vérifier en test qu'aucun code du moteur n'est sans message. */
export const ISSUE_CODES = Object.keys(MESSAGES);
