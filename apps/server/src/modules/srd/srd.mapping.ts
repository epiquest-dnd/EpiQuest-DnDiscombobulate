import { SKILL_IDS, type Skill } from '@epiquest/shared';
import { z } from 'zod';
import { DOCUMENT_KEY, documentKey, type RawEntry, type SrdCache } from './srd.cache.ts';
import type {
  Ability,
  BackgroundEntry,
  ClassEntry,
  ConditionEntry,
  FeatCategory,
  FeatEntry,
  ItemCategory,
  ItemEntry,
  MonsterEntry,
  RuleEntry,
  SpeciesEntry,
  SpellEntry,
  SubclassEntry,
} from './srd.types.ts';

// Conversion des réponses brutes d'Open5e en entrées du schéma rules (ADR-0006).
//
// - Chaque entrée est vérifiée par un schéma zod des seuls champs utilisés : si Open5e change
//   son format, l'import échoue avec un message clair au lieu d'écrire des données fausses.
// - Toute entrée d'un autre document que srd-2024 est refusée (licences, ADR-0006).
// - Les textes affichables vont dans `text`, jamais dans `data` (modele-de-donnees.md §2).
// - Les actions (sorts, attaques) restent ici au format d'Open5e, nettoyé de ses textes ;
//   leur conversion au format des règles est l'objet de l'issue #38.

export class SrdMappingError extends Error {}

// --- Outils -----------------------------------------------------------------

const named = z.object({ name: z.string(), key: z.string() });

const ABILITIES: Record<string, Ability> = {
  strength: 'STR',
  dexterity: 'DEX',
  constitution: 'CON',
  intelligence: 'INT',
  wisdom: 'WIS',
  charisma: 'CHA',
};

export function toAbility(name: string): Ability {
  const ability = ABILITIES[name.trim().toLowerCase()];
  if (!ability) {
    throw new SrdMappingError(`Unknown ability: ${name}`);
  }
  return ability;
}

/** Identifiant stable dérivé d'un nom : « Multiattack » → `multiattack`. */
export function slug(name: string) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function textOrNull(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Retire les valeurs nulles et les objets vides : `extra` ne garde que ce qui existe. */
function compact(record: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value === null || value === undefined || value === '') continue;
    if (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) {
      continue;
    }
    out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parse<T extends z.ZodType>(schema: T, raw: RawEntry, resource: string): z.infer<T> {
  if (documentKey(raw) !== DOCUMENT_KEY) {
    throw new SrdMappingError(
      `${resource}/${raw.key}: document ${String(documentKey(raw))} refused, only ${DOCUMENT_KEY} is imported`,
    );
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new SrdMappingError(`${resource}/${raw.key}: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}

// --- Espèces ----------------------------------------------------------------

const speciesSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string().nullable(),
  is_subspecies: z.boolean(),
  subspecies_of: named.nullable(),
  traits: z.array(
    z.object({
      name: z.string(),
      desc: z.string(),
      type: z.string().nullable(),
      order: z.number(),
    }),
  ),
});

const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];

export function mapSpecies(raw: RawEntry): SpeciesEntry {
  const s = parse(speciesSchema, raw, 'species');
  const sizeText = s.traits.find((t) => t.type === 'SIZE')?.desc ?? '';
  // « Medium (about 4–7 feet tall) or Small (…), chosen when you select this species »
  // Dans l'ordre du texte : la première taille citée est celle par défaut.
  const lower = sizeText.toLowerCase();
  const sizes = SIZES.map((size) => ({ size, at: lower.search(new RegExp(`\\b${size}\\b`)) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.size);
  const speedText = s.traits.find((t) => t.type === 'SPEED')?.desc ?? '';
  const speed = /(\d+)\s*feet/i.exec(speedText);
  const traits = s.traits.map((t) => ({ id: slug(t.name), type: t.type, order: t.order }));
  // Ténacité naine : « Your Hit Point maximum increases by 1, and it increases by 1 again
  // whenever you gain a level. »
  const toughness = s.traits
    .map((t) => /Hit Point maximum increases by (\d+),[^.]*whenever you gain a level/i.exec(t.desc))
    .find(Boolean);
  return {
    kind: 'species',
    id: s.key,
    size: sizes[0] ?? null,
    speedFt: speed ? Number(speed[1]) : null,
    data: {
      sizes,
      subspeciesOf: s.subspecies_of?.key ?? null,
      hpBonusPerLevel: toughness ? Number(toughness[1]) : 0,
      traits,
    },
    text: {
      name: s.name,
      description: textOrNull(s.desc),
      extra: compact({ traits: textsById(s.traits) }),
    },
  };
}

function textsById(list: { name: string; desc: string }[]) {
  return Object.fromEntries(list.map((x) => [slug(x.name), { name: x.name, desc: x.desc }]));
}

// --- Classes et sous-classes -------------------------------------------------

const featureSchema = z.object({
  key: z.string(),
  name: z.string(),
  desc: z.string(),
  feature_type: z.string(),
  gained_at: z.array(z.object({ level: z.number().int(), detail: z.string().nullable() })),
  data_for_class_table: z.array(
    z.object({ level: z.number().int(), column_value: z.string().nullable() }),
  ),
});

const classSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string().nullable(),
  hit_dice: z.string().nullable(),
  caster_type: z.string().nullable(),
  subclass_of: named.nullable(),
  features: z.array(featureSchema),
  hit_points: z.record(z.string(), z.string().nullable()).nullable().optional(),
});

function mapFeatures(features: z.infer<typeof featureSchema>[]) {
  return {
    features: features.map((f) => ({
      id: f.key,
      type: f.feature_type,
      levels: f.gained_at.map((g) => g.level).sort((a, b) => a - b),
      table: f.data_for_class_table.map((row) => ({ level: row.level, value: row.column_value })),
    })),
    texts: Object.fromEntries(
      features.map((f) => [
        f.key,
        compact({
          name: f.name,
          desc: f.desc,
          // Précision propre à un niveau (« 2 uses »…), quand Open5e en donne une.
          details: compact(
            Object.fromEntries(f.gained_at.map((g) => [String(g.level), textOrNull(g.detail)])),
          ),
        }),
      ]),
    ),
  };
}

// « Charisma is your spellcasting ability for your Bard spells. » (« is the » pour l'Occultiste)
function spellcastingAbility(features: { desc: string }[]): Ability | null {
  for (const feature of features) {
    const match = /\b(\w+) is (?:your|the) spellcasting ability\b/i.exec(feature.desc);
    if (match?.[1]) {
      return toAbility(match[1]);
    }
  }
  return null;
}

type RawFeature = z.infer<typeof featureSchema>;

/** Une colonne de la table de classe, du niveau 1 au niveau 20 (`null` : pas de valeur). */
function levelColumn(feature: RawFeature | undefined): (string | null)[] {
  const column: (string | null)[] = Array.from({ length: 20 }, () => null);
  // Open5e ne trie pas les lignes (1, 10, 11… puis 2) et en répète parfois une : la dernière gagne.
  for (const row of feature?.data_for_class_table ?? []) {
    if (row.level >= 1 && row.level <= 20) {
      column[row.level - 1] = row.column_value;
    }
  }
  return column;
}

/** « +2 », « 3 », « 2nd », « — » → nombre (0 si vide). */
function columnNumber(value: string | null) {
  const match = /\d+/.exec(value ?? '');
  return match ? Number(match[0]) : 0;
}

function byName(features: RawFeature[], type: string, name: string) {
  return features.find((f) => f.feature_type === type && f.name.toLowerCase() === name);
}

// Progression par niveau, lue dans la table de classe : bonus de maîtrise, emplacements de
// sorts, magie de pacte, sorts mineurs et préparés. Aucune table n'est codée en dur.
function classProgression(features: RawFeature[], casterType: string | null) {
  const proficiency = features.find((f) => f.feature_type === 'PROFICIENCY_BONUS');
  if (!proficiency) {
    throw new SrdMappingError(`classes: no PROFICIENCY_BONUS table`);
  }
  const slotFeatures = features.filter((f) => f.feature_type === 'SPELL_SLOTS');
  const spellSlots =
    slotFeatures.length > 0
      ? Array.from({ length: 20 }, (_, levelIndex) => {
          const perSpellLevel = Array.from({ length: 9 }, () => 0);
          for (const feature of slotFeatures) {
            const spellLevel = columnNumber(feature.name); // « 1st » … « 9th »
            perSpellLevel[spellLevel - 1] = columnNumber(levelColumn(feature)[levelIndex] ?? null);
          }
          return perSpellLevel;
        })
      : null;
  const pactSlots = byName(features, 'CLASS_TABLE_DATA', 'spell slots');
  const pactLevel = byName(features, 'CLASS_TABLE_DATA', 'slot level');
  const optionalColumn = (name: string) => {
    const feature = byName(features, 'CLASS_TABLE_DATA', name);
    return feature ? levelColumn(feature).map(columnNumber) : null;
  };
  return {
    proficiencyBonus: levelColumn(proficiency).map(columnNumber),
    spellSlots,
    pactMagic:
      casterType === 'PACT' && pactSlots && pactLevel
        ? {
            slots: levelColumn(pactSlots).map(columnNumber),
            slotLevel: levelColumn(pactLevel).map(columnNumber),
          }
        : null,
    cantrips: optionalColumn('cantrips'),
    preparedSpells: optionalColumn('prepared spells'),
  };
}

// Tableau « Core Traits » (Markdown) : | Skill Proficiencies | Choose 2: Arcana, … |
function coreTraits(features: RawFeature[], classKey: string) {
  const table = features.find((f) => f.feature_type === 'CORE_TRAITS_TABLE');
  if (!table) {
    throw new SrdMappingError(`classes/${classKey}: no CORE_TRAITS_TABLE`);
  }
  const rows = new Map<string, string>();
  for (const line of table.desc.split('\n')) {
    const [, label, value] = line.split('|').map((cell) => cell.trim());
    if (label && value && !/^-+$/.test(label)) {
      rows.set(label.toLowerCase(), value);
    }
  }
  return rows;
}

// Open5e a des fautes de frappe dans ces tableaux (« Na ture », « In sight ») : on compare
// les noms sans espaces.
const SKILL_BY_COMPACT_NAME = new Map(
  SKILL_IDS.map((skill) => [skill.replace(/-/g, ''), skill] as const),
);

function toSkill(name: string, classKey: string): Skill {
  const skill = SKILL_BY_COMPACT_NAME.get(name.toLowerCase().replace(/[^a-z]/g, ''));
  if (!skill) {
    throw new SrdMappingError(`classes/${classKey}: unknown skill "${name}"`);
  }
  return skill;
}

// « Choose 2: Acrobatics, Animal Handling, or Survival » ; « Choose any 3 skills » (Barde).
function skillChoices(text: string, classKey: string) {
  const any = /^Choose any (\d+) skills?$/i.exec(text);
  if (any) {
    return { count: Number(any[1]), options: [...SKILL_IDS] };
  }
  const list = /^Choose (\d+):\s*(.+)$/i.exec(text);
  if (!list?.[2]) {
    throw new SrdMappingError(`classes/${classKey}: unexpected skill proficiencies "${text}"`);
  }
  const options = list[2]
    .split(/,\s*(?:or\s+)?|\s+or\s+/)
    .filter((name) => name.trim())
    .map((name) => toSkill(name, classKey));
  return { count: Number(list[1]), options };
}

// « Light, Medium, and Heavy armor and Shields » → ['light', 'medium', 'heavy', 'shield'].
function armorTraining(text: string) {
  return (['light', 'medium', 'heavy', 'shield'] as const).filter((category) =>
    new RegExp(`\\b${category}s?\\b`, 'i').test(text),
  );
}

// Défense sans armure : « your base Armor Class equals 10 plus your Dexterity and Wisdom
// modifiers ». Le Barbare garde ce bonus avec un bouclier, pas le Moine.
function unarmoredDefense(features: RawFeature[]) {
  for (const feature of features) {
    const match = /Armor Class equals 10 plus your (\w+) and (\w+) modifiers/i.exec(feature.desc);
    if (match?.[1] && match[2]) {
      return {
        abilities: [toAbility(match[1]), toAbility(match[2])],
        shieldAllowed: /can use a Shield and still gain/i.test(feature.desc),
      };
    }
  }
  return null;
}

export function mapClass(raw: RawEntry): ClassEntry | SubclassEntry {
  const c = parse(classSchema, raw, 'classes');
  const { features, texts } = mapFeatures(c.features);
  const text = {
    name: c.name,
    description: textOrNull(c.desc),
    extra: compact({ features: texts, hitPoints: compact(c.hit_points ?? {}) }),
  };
  if (c.subclass_of) {
    const levels = features.flatMap((f) => f.levels);
    return {
      kind: 'subclass',
      id: c.key,
      classId: c.subclass_of.key,
      level: levels.length > 0 ? Math.min(...levels) : 3,
      data: { features },
      text,
    };
  }
  const traits = coreTraits(c.features, c.key);
  const hitDie = /^d(\d+)$/i.exec(c.hit_dice ?? '');
  if (!hitDie) {
    throw new SrdMappingError(`classes/${c.key}: unexpected hit_dice ${c.hit_dice}`);
  }
  return {
    kind: 'class',
    id: c.key,
    hitDie: Number(hitDie[1]),
    spellcastingAbility: spellcastingAbility(c.features),
    data: {
      casterType: c.caster_type,
      // Lues dans le tableau « Core Traits » (texte du SRD) : le champ `saving_throws` d'Open5e
      // est faux pour le Guerrier (Dex au lieu de Con) et le Moine (Sag au lieu de For).
      savingThrows: (traits.get('saving throw proficiencies') ?? '')
        .split(/\s+and\s+|,\s*/)
        .filter((name) => name.trim())
        .map(toAbility),
      skillChoices: skillChoices(traits.get('skill proficiencies') ?? '', c.key),
      armorTraining: armorTraining(traits.get('armor training') ?? ''),
      unarmoredDefense: unarmoredDefense(c.features),
      progression: classProgression(c.features, c.caster_type),
      features,
    },
    text,
  };
}

// --- Dons et historiques -----------------------------------------------------

const featSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string().nullable(),
  type: z.string(),
  prerequisite: z.string().nullable(),
  has_prerequisite: z.boolean(),
  benefits: z.array(z.object({ desc: z.string() })),
});

const FEAT_CATEGORIES: Record<string, FeatCategory> = {
  origin: 'origin',
  general: 'general',
  'fighting-style': 'fightingStyle',
  'epic-boon': 'epicBoon',
};

export function mapFeat(raw: RawEntry): FeatEntry {
  const f = parse(featSchema, raw, 'feats');
  const category = FEAT_CATEGORIES[slug(f.type)];
  if (!category) {
    throw new SrdMappingError(`feats/${f.key}: unknown type ${f.type}`);
  }
  // « Level 4+, Strength or Dexterity 13+ » : seul le niveau est structuré, le reste est relu
  // par l'assistant de création à partir du texte.
  const prerequisiteText = textOrNull(f.prerequisite);
  const level = prerequisiteText ? /Level (\d+)\+/i.exec(prerequisiteText) : null;
  return {
    kind: 'feat',
    id: f.key,
    category,
    prerequisite: prerequisiteText ? { level: level ? Number(level[1]) : null } : null,
    data: {
      benefitCount: f.benefits.length,
      // Vigilant : « When you roll Initiative, you can add your Proficiency Bonus to the roll. »
      initiativeBonus: f.benefits.some((b) =>
        /roll Initiative, you can add your Proficiency Bonus/i.test(b.desc),
      )
        ? 'proficiencyBonus'
        : null,
    },
    text: {
      name: f.name,
      description: textOrNull(f.desc),
      extra: compact({ prerequisite: prerequisiteText, benefits: f.benefits.map((b) => b.desc) }),
    },
  };
}

const backgroundSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string().nullable(),
  benefits: z.array(z.object({ name: z.string(), desc: z.string(), type: z.string() })),
});

export function mapBackground(raw: RawEntry, featIds: Set<string>): BackgroundEntry {
  const b = parse(backgroundSchema, raw, 'backgrounds');
  const benefit = (type: string) => b.benefits.find((x) => x.type === type)?.desc ?? '';

  // « Magic Initiate (Cleric) » → don srd-2024_magic-initiate, option `cleric`.
  const featMatch = /^([^(]+?)\s*(?:\(([^)]+)\))?\s*$/.exec(benefit('feat'));
  const featId = featMatch?.[1] ? `${DOCUMENT_KEY}_${slug(featMatch[1])}` : null;
  if (featId && !featIds.has(featId)) {
    throw new SrdMappingError(`backgrounds/${b.key}: feat ${featId} not found`);
  }

  return {
    kind: 'background',
    id: b.key,
    featId,
    data: {
      abilityScores: benefit('ability_score')
        .split(',')
        .filter((x) => x.trim())
        .map(toAbility),
      featOption: featMatch?.[2] ? slug(featMatch[2]) : null,
      // « Insight and Religion »
      skillProficiencies: benefit('skill_proficiency')
        .split(/,|\band\b/)
        .map((x) => slug(x))
        .filter(Boolean),
    },
    text: {
      name: b.name,
      description: textOrNull(b.desc),
      extra: compact(Object.fromEntries(b.benefits.map((x) => [x.type, x.desc]))),
    },
  };
}

// --- Sorts ------------------------------------------------------------------

const spellSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string(),
  level: z.number().int().min(0).max(9),
  school: named,
  classes: z.array(named),
  higher_level: z.string().nullable(),
  casting_time: z.string(),
  reaction_condition: z.string().nullable(),
  range: z.number().nullable(),
  range_text: z.string().nullable(),
  range_unit: z.string().nullable(),
  target_type: z.string().nullable(),
  target_count: z.number().nullable(),
  ritual: z.boolean(),
  verbal: z.boolean(),
  somatic: z.boolean(),
  material: z.boolean(),
  material_specified: z.string().nullable(),
  material_cost: z.string().nullable(),
  material_consumed: z.boolean(),
  duration: z.string(),
  concentration: z.boolean(),
  saving_throw_ability: z.string().nullable(),
  attack_roll: z.boolean(),
  damage_roll: z.string().nullable(),
  damage_types: z.array(z.string()),
  shape_type: z.string().nullable(),
  shape_size: z.number().nullable(),
  shape_size_unit: z.string().nullable(),
  casting_options: z.array(z.looseObject({ type: z.string(), desc: z.string().nullable() })),
});

export function mapSpell(raw: RawEntry): SpellEntry {
  const s = parse(spellSchema, raw, 'spells');
  const optionTexts = Object.fromEntries(
    s.casting_options.flatMap((o) => (o.desc ? [[o.type, o.desc]] : [])),
  );
  return {
    kind: 'spell',
    id: s.key,
    level: s.level,
    school: s.school.key,
    ritual: s.ritual,
    concentration: s.concentration,
    classIds: s.classes.map((c) => c.key).sort(),
    data: {
      castingTime: s.casting_time,
      range: s.range,
      rangeUnit: s.range_unit,
      targetType: s.target_type,
      targetCount: s.target_count,
      components: {
        verbal: s.verbal,
        somatic: s.somatic,
        material: s.material,
        materialCostGp: s.material_cost ? Number(s.material_cost) : null,
        materialConsumed: s.material_consumed,
      },
      duration: s.duration,
      savingThrow: textOrNull(s.saving_throw_ability) ? toAbility(s.saving_throw_ability!) : null,
      attackRoll: s.attack_roll,
      damageRoll: textOrNull(s.damage_roll),
      damageTypes: s.damage_types,
      shape: s.shape_type
        ? { type: s.shape_type, size: s.shape_size, unit: s.shape_size_unit }
        : null,
      castingOptions: s.casting_options.map(({ desc: _desc, ...option }) => option),
    },
    text: {
      name: s.name,
      description: s.desc,
      extra: compact({
        higherLevel: textOrNull(s.higher_level),
        range: textOrNull(s.range_text),
        material: textOrNull(s.material_specified),
        reactionCondition: textOrNull(s.reaction_condition),
        castingOptions: compact(optionTexts),
      }),
    },
  };
}

// --- Objets -----------------------------------------------------------------

const weaponSchema = z.looseObject({
  key: z.string(),
  damage_type: named.nullable(),
  damage_dice: z.string().nullable(),
  range: z.number().nullable(),
  long_range: z.number().nullable(),
  distance_unit: z.string().nullable(),
  is_simple: z.boolean(),
  is_improvised: z.boolean(),
  properties: z.array(
    z.object({
      property: z.object({ name: z.string(), type: z.string().nullable(), desc: z.string() }),
      detail: z.string().nullable(),
    }),
  ),
});

const armorSchema = z.looseObject({
  key: z.string(),
  category: z.string(),
  ac_base: z.number().nullable(),
  ac_add_dexmod: z.boolean(),
  ac_cap_dexmod: z.number().nullable(),
  grants_stealth_disadvantage: z.boolean(),
  strength_score_required: z.number().nullable(),
});

const itemSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  desc: z.string().nullable(),
  category: named,
  weapon: z.looseObject({ key: z.string() }).nullable(),
  armor: z.looseObject({ key: z.string() }).nullable(),
  weight: z.string().nullable(),
  weight_unit: z.string().nullable(),
  cost: z.string().nullable(),
  rarity: named.nullable().optional(),
  requires_attunement: z.boolean().optional(),
  attunement_detail: z.string().nullable().optional(),
});

const ITEM_CATEGORIES: Record<string, ItemCategory> = {
  weapon: 'weapon',
  armor: 'armor',
  shield: 'armor',
  tools: 'tool',
  mount: 'mount',
  'land-vehicle': 'vehicle',
  'waterborne-vehicle': 'vehicle',
};

function weaponData(w: z.infer<typeof weaponSchema>) {
  return {
    damageDice: w.damage_dice,
    damageType: w.damage_type?.key ?? null,
    rangeFt: w.range || null,
    longRangeFt: w.long_range || null,
    simple: w.is_simple,
    improvised: w.is_improvised,
    properties: w.properties.map((p) => ({
      id: slug(p.property.name),
      mastery: p.property.type === 'Mastery',
      detail: p.detail,
    })),
  };
}

function armorData(a: z.infer<typeof armorSchema>) {
  return {
    // Open5e range le bouclier parmi les armures lourdes (« heavy », CA de base 2) : c'est un
    // bouclier, qui s'ajoute à l'armure au lieu de la remplacer.
    category: a.key === `${DOCUMENT_KEY}_shield` ? 'shield' : a.category,
    acBase: a.ac_base,
    addDexModifier: a.ac_add_dexmod,
    maxDexModifier: a.ac_cap_dexmod,
    stealthDisadvantage: a.grants_stealth_disadvantage,
    strengthRequired: a.strength_score_required,
  };
}

export type ItemRefs = {
  weapons: Map<string, z.infer<typeof weaponSchema>>;
  armor: Map<string, z.infer<typeof armorSchema>>;
};

export function mapItem(raw: RawEntry, refs: ItemRefs, magic: boolean): ItemEntry {
  const i = parse(itemSchema, raw, magic ? 'magicitems' : 'items');
  const weapon = i.weapon ? refs.weapons.get(i.weapon.key) : null;
  const armor = i.armor ? refs.armor.get(i.armor.key) : null;
  if (i.weapon && !weapon) {
    throw new SrdMappingError(`items/${i.key}: weapon ${i.weapon.key} not found`);
  }
  if (i.armor && !armor) {
    throw new SrdMappingError(`items/${i.key}: armor ${i.armor.key} not found`);
  }
  const weight = i.weight === null ? null : Number(i.weight);
  const costGp = i.cost === null ? null : Number(i.cost);
  // Les objets du SRD n'ont pas de prix chez Open5e (0) : null plutôt qu'un objet gratuit.
  const costCp = costGp ? Math.round(costGp * 100) : null;
  const weaponProperties = weapon
    ? Object.fromEntries(weapon.properties.map((p) => [slug(p.property.name), p.property.desc]))
    : {};
  return {
    kind: 'item',
    id: i.key,
    category: magic ? 'magicItem' : (ITEM_CATEGORIES[i.category.key] ?? 'gear'),
    rarity: i.rarity?.key ?? null,
    weightLb: weight || null,
    costCp,
    requiresAttunement: i.requires_attunement ?? false,
    data: {
      // Catégorie d'Open5e, plus fine que la nôtre (potion, wondrous-item, adventuring-gear…).
      sourceCategory: i.category.key,
      weapon: weapon ? weaponData(weapon) : null,
      armor: armor ? armorData(armor) : null,
    },
    text: {
      name: i.name,
      description: textOrNull(i.desc),
      extra: compact({
        attunement: textOrNull(i.attunement_detail),
        weaponProperties: compact(weaponProperties),
      }),
    },
  };
}

// --- Monstres ---------------------------------------------------------------

const attackSchema = z.object({
  name: z.string(),
  attack_type: z.string(),
  to_hit_mod: z.number().nullable(),
  reach: z.number().nullable(),
  range: z.number().nullable(),
  long_range: z.number().nullable(),
  target_creature_only: z.boolean(),
  damage_die_count: z.number().nullable(),
  damage_die_type: z.string().nullable(),
  damage_bonus: z.number().nullable(),
  damage_type: named.nullable(),
  extra_damage_die_count: z.number().nullable(),
  extra_damage_die_type: z.string().nullable(),
  extra_damage_bonus: z.number().nullable(),
  extra_damage_type: named.nullable(),
});

const monsterSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  type: named,
  size: named,
  challenge_rating: z.number(),
  experience_points: z.number().int(),
  proficiency_bonus: z.number().nullable(),
  category: z.string().nullable(),
  subcategory: z.string().nullable(),
  alignment: z.string().nullable(),
  armor_class: z.number().int(),
  armor_detail: z.string().nullable(),
  hit_points: z.number().int(),
  hit_dice: z.string().nullable(),
  speed_all: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()]).nullable()),
  ability_scores: z.record(z.string(), z.number()),
  initiative_bonus: z.number().nullable(),
  saving_throws: z.record(z.string(), z.number()),
  skill_bonuses: z.record(z.string(), z.number()),
  passive_perception: z.number().nullable(),
  resistances_and_immunities: z.object({
    damage_immunities: z.array(named),
    damage_resistances: z.array(named),
    damage_vulnerabilities: z.array(named),
    condition_immunities: z.array(named),
    damage_immunities_display: z.string(),
    damage_resistances_display: z.string(),
    damage_vulnerabilities_display: z.string(),
    condition_immunities_display: z.string(),
  }),
  languages: z.object({ as_string: z.string(), data: z.array(named) }),
  darkvision_range: z.number().nullable(),
  blindsight_range: z.number().nullable(),
  tremorsense_range: z.number().nullable(),
  truesight_range: z.number().nullable(),
  actions: z.array(
    z.object({
      name: z.string(),
      desc: z.string(),
      action_type: z.string(),
      order_in_statblock: z.number().nullable(),
      legendary_action_cost: z.number().nullable(),
      limited_to_form: z.string().nullable(),
      usage_limits: z.object({ type: z.string(), param: z.number().nullable() }).nullable(),
      attacks: z.array(attackSchema),
    }),
  ),
  traits: z.array(z.object({ name: z.string(), desc: z.string() })),
});

function dice(count: number | null, die: string | null, bonus: number | null) {
  if (!count || !die) return bonus ? String(bonus) : null;
  const base = `${count}${die.toLowerCase()}`;
  return bonus ? `${base}${bonus > 0 ? '+' : ''}${bonus}` : base;
}

function mapAttack(a: z.infer<typeof attackSchema>) {
  // Open5e range parfois le type de dégâts principal dans extra_damage_type (format-des-regles.md §7).
  const primaryInExtra = !a.damage_type && !a.extra_damage_die_count && a.extra_damage_type;
  return {
    type: a.attack_type,
    toHit: a.to_hit_mod,
    reachFt: a.reach,
    rangeFt: a.range,
    longRangeFt: a.long_range,
    creatureOnly: a.target_creature_only,
    damage: {
      dice: dice(a.damage_die_count, a.damage_die_type, a.damage_bonus),
      type: (primaryInExtra ? a.extra_damage_type : a.damage_type)?.key ?? null,
    },
    extraDamage:
      a.extra_damage_die_count && a.extra_damage_type
        ? {
            dice: dice(a.extra_damage_die_count, a.extra_damage_die_type, a.extra_damage_bonus),
            type: a.extra_damage_type.key,
          }
        : null,
  };
}

export function mapMonster(raw: RawEntry): MonsterEntry {
  const m = parse(monsterSchema, raw, 'creatures');
  const ri = m.resistances_and_immunities;
  const keys = (list: { key: string }[]) => list.map((x) => x.key);
  const actionId = (name: string) => `${m.key}.${slug(name)}`;
  return {
    kind: 'monster',
    id: m.key,
    creatureType: m.type.key,
    size: m.size.key,
    challengeRating: m.challenge_rating,
    xp: m.experience_points,
    data: {
      category: m.category,
      subcategory: m.subcategory,
      armorClass: m.armor_class,
      hitPoints: m.hit_points,
      hitDice: m.hit_dice?.replace(/\s+/g, '').toLowerCase() ?? null,
      speed: m.speed_all,
      abilityScores: Object.fromEntries(
        Object.entries(m.ability_scores).map(([name, score]) => [toAbility(name), score]),
      ),
      savingThrows: Object.fromEntries(
        Object.entries(m.saving_throws).map(([name, bonus]) => [toAbility(name), bonus]),
      ),
      skills: m.skill_bonuses,
      initiativeBonus: m.initiative_bonus,
      proficiencyBonus: m.proficiency_bonus,
      passivePerception: m.passive_perception,
      senses: {
        darkvisionFt: m.darkvision_range,
        blindsightFt: m.blindsight_range,
        tremorsenseFt: m.tremorsense_range,
        truesightFt: m.truesight_range,
      },
      damageImmunities: keys(ri.damage_immunities),
      damageResistances: keys(ri.damage_resistances),
      damageVulnerabilities: keys(ri.damage_vulnerabilities),
      conditionImmunities: keys(ri.condition_immunities),
      languages: keys(m.languages.data),
      // Identifiants des actions : clé de la créature + nom (format-des-regles.md §2).
      actions: m.actions.map((a) => ({
        id: actionId(a.name),
        type: a.action_type,
        order: a.order_in_statblock,
        legendaryCost: a.action_type === 'LEGENDARY_ACTION' ? a.legendary_action_cost : null,
        usage: a.usage_limits,
        limitedToForm: a.limited_to_form,
        attacks: a.attacks.map(mapAttack),
      })),
      traits: m.traits.map((t) => ({ id: actionId(t.name) })),
    },
    text: {
      name: m.name,
      description: null,
      extra: compact({
        alignment: textOrNull(m.alignment),
        armor: textOrNull(m.armor_detail),
        languages: textOrNull(m.languages.as_string),
        damageImmunities: textOrNull(ri.damage_immunities_display),
        damageResistances: textOrNull(ri.damage_resistances_display),
        damageVulnerabilities: textOrNull(ri.damage_vulnerabilities_display),
        conditionImmunities: textOrNull(ri.condition_immunities_display),
        actions: Object.fromEntries(
          m.actions.map((a) => [actionId(a.name), { name: a.name, desc: a.desc }]),
        ),
        traits: Object.fromEntries(
          m.traits.map((t) => [actionId(t.name), { name: t.name, desc: t.desc }]),
        ),
      }),
    },
  };
}

// --- États ------------------------------------------------------------------

const conditionSchema = z.looseObject({
  key: z.string(),
  name: z.string(),
  descriptions: z
    .array(z.object({ desc: z.string(), document: z.literal(DOCUMENT_KEY) }))
    .length(1),
});

// Les 15 états du SRD (format-des-regles.md §4) : la liste fermée acceptée par le moteur.
export const SRD_CONDITIONS = [
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious',
];

export function mapCondition(raw: RawEntry): ConditionEntry {
  // Rangés par Open5e dans le document `core`, avec la description du SRD 5.2 (keepSrd).
  const result = conditionSchema.safeParse(raw);
  if (!result.success || !SRD_CONDITIONS.includes(result.data.key)) {
    throw new SrdMappingError(`conditions/${raw.key}: not an SRD 5.2 condition`);
  }
  const c = result.data;
  return {
    kind: 'condition',
    id: c.key,
    data: {},
    text: { name: c.name, description: c.descriptions[0]!.desc, extra: null },
  };
}

// --- Cache complet ----------------------------------------------------------

export function mapCache(resources: SrdCache['resources']): RuleEntry[] {
  const feats = resources.feats.map(mapFeat);
  const featIds = new Set(feats.map((f) => f.id));
  const refs: ItemRefs = {
    weapons: new Map(
      resources.weapons.map((w) => {
        const parsed = parse(weaponSchema, w, 'weapons');
        return [parsed.key, parsed];
      }),
    ),
    armor: new Map(
      resources.armor.map((a) => {
        const parsed = parse(armorSchema, a, 'armor');
        return [parsed.key, parsed];
      }),
    ),
  };
  const entries: RuleEntry[] = [
    ...resources.conditions.map(mapCondition),
    ...resources.species.map(mapSpecies),
    ...feats,
    ...resources.backgrounds.map((b) => mapBackground(b, featIds)),
    ...resources.classes.map(mapClass),
    ...resources.spells.map(mapSpell),
    ...resources.items.map((i) => mapItem(i, refs, false)),
    ...resources.magicitems.map((i) => mapItem(i, refs, true)),
    ...resources.creatures.map(mapMonster),
  ];

  // Un identifiant est unique par type (clé de rule_entry : kind, id). Open5e réutilise une même
  // clé d'un type à l'autre (`srd-2024_shield` : sort et objet), jamais dans un même type.
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = `${entry.kind}/${entry.id}`;
    if (seen.has(key)) {
      throw new SrdMappingError(`Duplicate ${key}`);
    }
    seen.add(key);
  }
  return entries;
}
