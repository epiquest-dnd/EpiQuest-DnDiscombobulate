import type { CharacterChoices, CharacterDraft } from '@epiquest/shared';
import type { RulesLookup } from './character.types.ts';

// Choix encore possibles pour un brouillon (issue #29) : ce que l'assistant de création doit
// encore proposer, tiré des données de règles. Le client n'a pas à connaître les règles.
// Ces choix guident ; leur validation complète (nombre, prérequis) est l'objet de l'issue #32.

export function characterChoices(draft: CharacterDraft, rules: RulesLookup): CharacterChoices {
  const species = draft.speciesId ? rules.species(draft.speciesId) : undefined;
  const background = draft.backgroundId ? rules.background(draft.backgroundId) : undefined;
  const cls = draft.levels[0] ? rules.class(draft.levels[0].classId) : undefined;
  const level = draft.levels.length;

  // Sous-classe : proposée une fois son niveau atteint, tant qu'aucune n'est choisie.
  let subclass: CharacterChoices['subclass'] = null;
  if (cls && !draft.levels.some((entry) => entry.subclassId)) {
    const options = rules.subclassesOf(cls.id);
    const subclassLevel = Math.min(...options.map((s) => s.level));
    if (options.length > 0 && level >= subclassLevel) {
      subclass = { level: subclassLevel, options: options.map((s) => s.id).sort() };
    }
  }

  return {
    size: species && species.sizes.length > 1 ? species.sizes : null,
    backgroundBonuses: background ? { abilities: background.abilityScores } : null,
    // Une compétence déjà donnée par l'historique ne se choisit pas une seconde fois (SRD 5.2).
    classSkills: cls
      ? {
          count: cls.skillChoices.count,
          options: cls.skillChoices.options.filter(
            (skill) => !background?.skillProficiencies.includes(skill),
          ),
        }
      : null,
    subclass,
    abilityScoreImprovementLevels: (cls?.abilityScoreImprovementLevels ?? []).filter((at) => {
      const entry = draft.levels[at - 1];
      const chosen =
        entry && (Object.keys(entry.abilityIncrease ?? {}).length > 0 || Boolean(entry.featId));
      return at <= level && !chosen;
    }),
    nextLevel: cls && level < 20 ? level + 1 : null,
  };
}
