import { z } from 'zod';

// Notions de base du SRD 5.2, communes au serveur, au moteur de règles et aux clients.
// Ce sont des règles générales, pas des cas de classe : la liste des compétences et la
// caractéristique de chacune sont fixées par le SRD (« Skills »).

export const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;
export const abilitySchema = z.enum(ABILITIES);
export type Ability = (typeof ABILITIES)[number];

/** Compétence → caractéristique associée. */
export const SKILLS = {
  acrobatics: 'DEX',
  'animal-handling': 'WIS',
  arcana: 'INT',
  athletics: 'STR',
  deception: 'CHA',
  history: 'INT',
  insight: 'WIS',
  intimidation: 'CHA',
  investigation: 'INT',
  medicine: 'WIS',
  nature: 'INT',
  perception: 'WIS',
  performance: 'CHA',
  persuasion: 'CHA',
  religion: 'INT',
  'sleight-of-hand': 'DEX',
  stealth: 'DEX',
  survival: 'WIS',
} as const satisfies Record<string, Ability>;

export type Skill = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as Skill[];
export const skillSchema = z.enum(SKILL_IDS as [Skill, ...Skill[]]);

export const CREATURE_SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export type CreatureSize = (typeof CREATURE_SIZES)[number];
