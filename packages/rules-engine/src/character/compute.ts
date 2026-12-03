import {
  ABILITIES,
  SKILL_IDS,
  SKILLS,
  type Ability,
  type CharacterDraft,
  type CreatureSize,
  type FieldError,
  type Skill,
} from '@epiquest/shared';
import { abilityModifier } from '../abilities.ts';
import type {
  AbilitySheet,
  ArmorClassSheet,
  CharacterResult,
  CharacterSheet,
  ClassRules,
  ItemRules,
  Proficiency,
  RulesLookup,
  SkillSheet,
  SpellcastingSheet,
} from './character.types.ts';

// Calcul de la fiche d'un personnage à partir de ses choix (issues #28 et #118).
// Règles du SRD 5.2 ; tout ce qui dépend de la classe, de l'espèce, de l'historique ou d'un objet
// vient des données de règles (RulesLookup), jamais d'un cas codé ici.
// Détail et références : docs/technique/moteur-de-regles.md.

/** Plafond des augmentations de caractéristique (historique, « Ability Score Improvement »). */
const ABILITY_INCREASE_CAP = 20;
const MAX_ATTUNED_ITEMS = 3;

// Capacité de charge : multiplicateur par taille (SRD 5.2, « Carrying Capacity »).
const CARRY_MULTIPLIER: Record<CreatureSize, number> = {
  tiny: 0.5,
  small: 1,
  medium: 1,
  large: 2,
  huge: 4,
  gargantuan: 8,
};

class Issues {
  readonly list: FieldError[] = [];

  add(path: string, code: string, params?: Record<string, string | number>) {
    this.list.push(params ? { path, code, params } : { path, code });
  }
}

export function computeCharacter(draft: CharacterDraft, rules: RulesLookup): CharacterResult {
  const issues = new Issues();

  // --- Niveaux et classe ---------------------------------------------------
  const { levels } = draft;
  if (levels.length === 0) {
    issues.add('levels', 'character.noLevels');
  }
  levels.forEach((entry, index) => {
    if (entry.level !== index + 1) {
      issues.add(`levels.${index}.level`, 'character.levelsNotSequential', { expected: index + 1 });
    }
  });
  const classId = levels[0]?.classId;
  const cls = classId ? rules.class(classId) : undefined;
  if (classId && !cls) {
    issues.add('levels.0.classId', 'character.unknownClass', { id: classId });
  }
  levels.forEach((entry, index) => {
    // Le multiclassage n'est pas prévu en v1 (modele-de-donnees.md §5.1).
    if (index > 0 && entry.classId !== classId) {
      issues.add(`levels.${index}.classId`, 'character.multiclassNotSupported');
    }
  });
  const subclassId = checkSubclass(draft, rules, issues);

  // --- Espèce, historique, dons ----------------------------------------------
  const species = lookup(
    draft.speciesId,
    rules.species,
    'speciesId',
    'character.unknownSpecies',
    issues,
  );
  const background = lookup(
    draft.backgroundId,
    rules.background,
    'backgroundId',
    'character.unknownBackground',
    issues,
  );
  // Dons : celui de l'historique, le don d'origine en plus (Humain) et ceux choisis aux niveaux.
  const featSources: { id: string | null | undefined; path: string }[] = [
    { id: background?.featId, path: 'backgroundId' },
    { id: draft.originFeatId, path: 'originFeatId' },
    ...levels.map((entry, index) => ({ id: entry.featId, path: `levels.${index}.featId` })),
  ];
  const feats = featSources.flatMap(({ id, path }) => {
    const feat = lookup(id, rules.feat, path, 'character.unknownFeat', issues);
    return feat ? [feat] : [];
  });

  // --- Caractéristiques ------------------------------------------------------
  const base = draft.baseAbilities ?? {};
  for (const ability of ABILITIES) {
    if (base[ability] === undefined) {
      issues.add(`baseAbilities.${ability}`, 'character.missingAbility');
    }
  }
  if (!cls || ABILITIES.some((ability) => base[ability] === undefined)) {
    return { sheet: null, issues: issues.list };
  }

  const increases = abilityIncreases(draft, background?.abilityScores ?? null, issues);
  const scores = {} as Record<Ability, number>;
  for (const ability of ABILITIES) {
    const score = base[ability]!;
    const raised = score + increases[ability];
    if (raised > ABILITY_INCREASE_CAP && increases[ability] > 0) {
      issues.add(`abilities.${ability}`, 'character.abilityAboveMaximum', {
        max: ABILITY_INCREASE_CAP,
      });
    }
    // Une augmentation ne dépasse jamais 20 ; une valeur de base déjà au-dessus reste telle quelle.
    scores[ability] =
      increases[ability] > 0 ? Math.max(score, Math.min(raised, ABILITY_INCREASE_CAP)) : score;
  }
  const mod = (ability: Ability) => abilityModifier(scores[ability]);

  // --- Bonus de maîtrise, sauvegardes, compétences ---------------------------
  const level = levels.length;
  const proficiencyBonus = proficiencyBonusAt(cls, level);

  const abilities = {} as Record<Ability, AbilitySheet>;
  for (const ability of ABILITIES) {
    const proficient = cls.savingThrows.includes(ability);
    abilities[ability] = {
      score: scores[ability],
      modifier: mod(ability),
      savingThrow: { bonus: mod(ability) + (proficient ? proficiencyBonus : 0), proficient },
    };
  }

  const proficient = new Set<Skill>([...(background?.skillProficiencies ?? []), ...draft.skills]);
  const expertise = new Set<Skill>();
  levels.forEach((entry, index) => {
    (entry.expertise ?? []).forEach((skill, skillIndex) => {
      if (!proficient.has(skill)) {
        issues.add(
          `levels.${index}.expertise.${skillIndex}`,
          'character.expertiseWithoutProficiency',
          {
            skill,
          },
        );
        return;
      }
      expertise.add(skill);
    });
  });
  const skills = {} as Record<Skill, SkillSheet>;
  for (const skill of SKILL_IDS) {
    const ability = SKILLS[skill];
    const proficiency: Proficiency = expertise.has(skill)
      ? 'expertise'
      : proficient.has(skill)
        ? 'proficient'
        : 'none';
    // Expertise : bonus de maîtrise doublé (SRD 5.2, « Expertise »).
    const multiplier = proficiency === 'expertise' ? 2 : proficiency === 'proficient' ? 1 : 0;
    skills[skill] = { ability, bonus: mod(ability) + proficiencyBonus * multiplier, proficiency };
  }

  // Initiative : modificateur de Dextérité, plus les bonus de dons (Vigilant).
  const initiative =
    mod('DEX') +
    feats.filter((feat) => feat.initiativeBonus === 'proficiencyBonus').length * proficiencyBonus;

  // --- Taille et équipement --------------------------------------------------
  const size = chooseSize(draft, species?.sizes ?? [], issues);
  const worn = wornItems(draft, rules, issues);
  const armorClass = computeArmorClass(cls, worn.armor, worn.shield, mod);
  let speedFt = species?.speedFt ?? 30;
  // Armure trop lourde pour sa Force : vitesse réduite de 10 pieds (SRD 5.2, « Armor »).
  const strengthRequired = worn.armor?.item.armor?.strengthRequired;
  if (strengthRequired && scores.STR < strengthRequired) {
    speedFt -= 10;
  }
  const multiplier = CARRY_MULTIPLIER[size];
  const capacityLb = scores.STR * 15 * multiplier;

  const sheet: CharacterSheet = {
    level,
    classId: cls.id,
    subclassId,
    proficiencyBonus,
    abilities,
    skills,
    passivePerception: 10 + skills.perception.bonus,
    initiative,
    size,
    speedFt,
    armorClass,
    hitPoints: {
      max: maxHitPoints(draft, cls, species?.hpBonusPerLevel ?? 0, mod('CON'), issues),
      hitDice: { die: cls.hitDie, count: level },
    },
    spellcasting: spellcasting(cls, level, proficiencyBonus, mod),
    carrying: {
      weightLb: worn.weightLb,
      capacityLb,
      dragLiftPushLb: scores.STR * 30 * multiplier,
      overCapacity: worn.weightLb > capacityLb,
    },
  };
  return { sheet, issues: issues.list };
}

function lookup<T>(
  id: string | null | undefined,
  find: (id: string) => T | undefined,
  path: string,
  code: string,
  issues: Issues,
): T | undefined {
  if (!id) {
    return undefined;
  }
  const found = find(id);
  if (!found) {
    issues.add(path, code, { id });
  }
  return found;
}

function checkSubclass(draft: CharacterDraft, rules: RulesLookup, issues: Issues) {
  let subclassId: string | null = null;
  draft.levels.forEach((entry, index) => {
    if (!entry.subclassId) {
      return;
    }
    const subclass = rules.subclass(entry.subclassId);
    const path = `levels.${index}.subclassId`;
    if (!subclass) {
      issues.add(path, 'character.unknownSubclass', { id: entry.subclassId });
    } else if (subclass.classId !== entry.classId) {
      issues.add(path, 'character.subclassOfOtherClass', { id: entry.subclassId });
    } else if (entry.level < subclass.level) {
      issues.add(path, 'character.subclassTooEarly', { level: subclass.level });
    } else {
      subclassId = subclass.id;
    }
  });
  return subclassId;
}

// Augmentations : historique (+2/+1 ou +1/+1/+1 sur ses caractéristiques proposées) et
// « Ability Score Improvement » (+2, ou +1 et +1). Une répartition invalide est signalée et ignorée.
function abilityIncreases(draft: CharacterDraft, allowed: Ability[] | null, issues: Issues) {
  const total = Object.fromEntries(ABILITIES.map((a) => [a, 0])) as Record<Ability, number>;

  const bonuses = draft.backgroundBonuses ?? {};
  const bonusEntries = Object.entries(bonuses) as [Ability, number][];
  if (bonusEntries.length > 0) {
    if (!allowed) {
      issues.add('backgroundBonuses', 'character.backgroundRequired');
    } else {
      const outside = bonusEntries.filter(([ability]) => !allowed.includes(ability));
      for (const [ability] of outside) {
        issues.add(`backgroundBonuses.${ability}`, 'character.backgroundBonusNotAllowed', {
          allowed: allowed.join(', '),
        });
      }
      const pattern = bonusEntries
        .map(([, value]) => value)
        .sort((a, b) => b - a)
        .join(',');
      if (pattern !== '2,1' && pattern !== '1,1,1') {
        issues.add('backgroundBonuses', 'character.invalidBackgroundBonuses');
      } else if (outside.length === 0) {
        for (const [ability, value] of bonusEntries) total[ability] += value;
      }
    }
  }

  draft.levels.forEach((entry, index) => {
    const increase = Object.entries(entry.abilityIncrease ?? {}) as [Ability, number][];
    if (increase.length === 0) {
      return;
    }
    const pattern = increase
      .map(([, value]) => value)
      .sort((a, b) => b - a)
      .join(',');
    if (pattern !== '2' && pattern !== '1,1') {
      issues.add(`levels.${index}.abilityIncrease`, 'character.invalidAbilityIncrease');
      return;
    }
    for (const [ability, value] of increase) total[ability] += value;
  });
  return total;
}

/** Bonus de maîtrise : table de la classe, ou la règle générale si la table manque. */
export function proficiencyBonusAt(cls: Pick<ClassRules, 'progression'>, level: number) {
  return cls.progression.proficiencyBonus[level - 1] || Math.ceil(level / 4) + 1;
}

function chooseSize(draft: CharacterDraft, sizes: CreatureSize[], issues: Issues): CreatureSize {
  if (draft.size) {
    if (sizes.includes(draft.size)) {
      return draft.size;
    }
    if (sizes.length > 0) {
      issues.add('size', 'character.sizeNotAvailable', { allowed: sizes.join(', ') });
    }
  }
  return sizes[0] ?? 'medium';
}

type Worn = { index: number; item: ItemRules };

function wornItems(draft: CharacterDraft, rules: RulesLookup, issues: Issues) {
  let armor: Worn | null = null;
  let shield: Worn | null = null;
  let weightLb = 0;
  let attuned = 0;
  draft.inventory.forEach((entry, index) => {
    const item = rules.item(entry.itemId);
    if (!item) {
      issues.add(`inventory.${index}.itemId`, 'character.unknownItem', { id: entry.itemId });
      return;
    }
    weightLb += (item.weightLb ?? 0) * entry.quantity;
    if (entry.attuned) attuned++;
    if (!entry.equipped || !item.armor) {
      return;
    }
    if (item.armor.category === 'shield') {
      if (shield) issues.add(`inventory.${index}.equipped`, 'character.severalShields');
      else shield = { index, item };
    } else if (armor) {
      issues.add(`inventory.${index}.equipped`, 'character.severalArmors');
    } else {
      armor = { index, item };
    }
  });
  if (attuned > MAX_ATTUNED_ITEMS) {
    issues.add('inventory', 'character.tooManyAttunedItems', { max: MAX_ATTUNED_ITEMS });
  }
  // Arrondi au dixième : les poids du SRD ont au plus une décimale (0,25 lb pour certains objets).
  return {
    armor: armor as Worn | null,
    shield: shield as Worn | null,
    weightLb: Math.round(weightLb * 100) / 100,
  };
}

// Classe d'armure (SRD 5.2, « Armor Class ») : armure portée, sinon 10 + Dex, ou la Défense
// sans armure de la classe si elle est meilleure ; plus le bonus du bouclier.
function computeArmorClass(
  cls: ClassRules,
  armor: Worn | null,
  shield: Worn | null,
  mod: (ability: Ability) => number,
): ArmorClassSheet {
  const shieldBonus = shield?.item.armor?.acBase ?? 0;
  const shieldId = shield?.item.id ?? null;
  const worn = armor?.item.armor;
  if (armor && worn) {
    const dex = worn.addDexModifier ? Math.min(mod('DEX'), worn.maxDexModifier ?? Infinity) : 0;
    return {
      value: worn.acBase + dex + shieldBonus,
      base: 'armor',
      armorId: armor.item.id,
      shieldId,
    };
  }
  const unarmored = 10 + mod('DEX');
  const defense = cls.unarmoredDefense;
  if (defense && (defense.shieldAllowed || !shield)) {
    const value = 10 + defense.abilities.reduce((sum, ability) => sum + mod(ability), 0);
    if (value > unarmored) {
      return { value: value + shieldBonus, base: 'unarmoredDefense', armorId: null, shieldId };
    }
  }
  return { value: unarmored + shieldBonus, base: 'unarmored', armorId: null, shieldId };
}

// Points de vie maximum (SRD 5.2, « Hit Points ») : au niveau 1, le dé de vie au maximum ;
// ensuite, par niveau, le maximum, la moyenne (moitié du dé + 1) ou le jet ; chaque niveau
// ajoute le modificateur de Constitution, avec au moins 1 PV, et le bonus d'espèce.
function maxHitPoints(
  draft: CharacterDraft,
  cls: ClassRules,
  speciesBonusPerLevel: number,
  constitution: number,
  issues: Issues,
) {
  const die = cls.hitDie;
  const average = Math.floor(die / 2) + 1;
  let total = 0;
  draft.levels.forEach((entry, index) => {
    let gained = die;
    if (index > 0 && entry.hpMethod === 'average') {
      gained = average;
    } else if (index > 0 && entry.hpMethod === 'roll') {
      if (entry.hpRoll == null) {
        issues.add(`levels.${index}.hpRoll`, 'character.missingHpRoll');
        gained = average;
      } else if (entry.hpRoll > die) {
        issues.add(`levels.${index}.hpRoll`, 'character.hpRollOutOfRange', { max: die });
        gained = average;
      } else {
        gained = entry.hpRoll;
      }
    }
    total += Math.max(1, gained + constitution) + speciesBonusPerLevel;
  });
  return total;
}

// Incantation : DD = 8 + maîtrise + modificateur, attaque = maîtrise + modificateur
// (SRD 5.2, « Spellcasting ») ; emplacements et nombres de sorts lus dans la table de la classe.
function spellcasting(
  cls: ClassRules,
  level: number,
  proficiencyBonus: number,
  mod: (ability: Ability) => number,
): SpellcastingSheet | null {
  if (!cls.spellcastingAbility) {
    return null;
  }
  const { progression } = cls;
  const modifier = mod(cls.spellcastingAbility);
  const at = (column: number[] | null | undefined) => column?.[level - 1] ?? null;
  const pactSlots = at(progression.pactMagic?.slots);
  return {
    classId: cls.id,
    ability: cls.spellcastingAbility,
    saveDc: 8 + proficiencyBonus + modifier,
    attackBonus: proficiencyBonus + modifier,
    slots: progression.spellSlots?.[level - 1] ?? Array.from({ length: 9 }, () => 0),
    pactMagic: pactSlots
      ? { slots: pactSlots, slotLevel: at(progression.pactMagic?.slotLevel) ?? 1 }
      : null,
    cantrips: at(progression.cantrips),
    preparedSpells: at(progression.preparedSpells),
  };
}
