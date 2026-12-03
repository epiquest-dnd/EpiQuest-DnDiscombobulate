import type { ClassRules } from '@epiquest/rules-engine';
import { describe, expect, it } from 'vitest';
import { keepSrd, readCache, type RawEntry } from './srd.cache.ts';
import {
  SRD_CONDITIONS,
  SrdMappingError,
  mapBackground,
  mapCache,
  mapClass,
  mapMonster,
  mapSpecies,
  mapSpell,
  slug,
  toAbility,
} from './srd.mapping.ts';

// Conversion des réponses d'Open5e, sur le cache réel du dépôt (aucun appel réseau).
const cache = await readCache();
const find = (list: RawEntry[], key: string) => {
  const entry = list.find((e) => e.key === key);
  if (!entry) throw new Error(`${key} missing from cache`);
  return entry;
};

describe('cache du SRD', () => {
  it('ne contient que le document srd-2024, et les 15 états du SRD', () => {
    for (const [resource, entries] of Object.entries(cache.resources)) {
      for (const entry of entries) {
        const document = (entry.document as { key: string } | string | undefined) ?? '';
        const key = typeof document === 'string' ? document : document.key;
        expect(key, `${resource}/${entry.key}`).toBe(
          resource === 'conditions' ? 'core' : 'srd-2024',
        );
      }
    }
    expect(cache.resources.conditions.map((c) => c.key).sort()).toEqual(SRD_CONDITIONS);
  });

  it("écarte les autres documents qu'Open5e renvoie malgré le filtre", () => {
    const entries = [
      { key: 'srd-2024_dagger', document: { key: 'srd-2024' } },
      { key: 'srd_dagger', document: { key: 'srd-2014' } },
      { key: 'vom_amulet', document: { key: 'vom' } },
    ];
    expect(keepSrd('items', entries).map((e) => e.key)).toEqual(['srd-2024_dagger']);
  });

  it("ne garde que la description du SRD 5.2 d'un état", () => {
    const blinded = {
      key: 'blinded',
      document: 'core',
      descriptions: [
        { desc: '2014', document: 'srd-2014' },
        { desc: '2024', document: 'srd-2024' },
        { desc: 'a5e', document: 'a5e-ag' },
      ],
    };
    const homebrew = { key: 'a5e-ag_bloodied', document: 'a5e-ag', descriptions: [] };
    expect(keepSrd('conditions', [blinded, homebrew])).toEqual([
      { ...blinded, descriptions: [{ desc: '2024', document: 'srd-2024' }] },
    ]);
  });
});

describe('conversion', () => {
  const entries = mapCache(cache.resources);
  const byKind = (kind: string) => entries.filter((e) => e.kind === kind);

  it('convertit tout le SRD 5.2', () => {
    expect(byKind('spell')).toHaveLength(339);
    expect(byKind('class')).toHaveLength(12);
    expect(byKind('subclass')).toHaveLength(12);
    expect(byKind('species')).toHaveLength(9);
    expect(byKind('background')).toHaveLength(4);
    expect(byKind('feat')).toHaveLength(17);
    expect(byKind('condition')).toHaveLength(15);
    expect(byKind('monster')).toHaveLength(331);
  });

  it('garde une même clé dans deux types différents (sort et objet Shield)', () => {
    const shields = entries.filter((e) => e.id === 'srd-2024_shield').map((e) => e.kind);
    expect(shields.sort()).toEqual(['item', 'spell']);
  });

  it("refuse une entrée d'un autre document que srd-2024", () => {
    const fireball = find(cache.resources.spells, 'srd-2024_fireball');
    expect(() => mapSpell({ ...fireball, document: { key: 'vom' } })).toThrow(SrdMappingError);
  });

  it("échoue avec un message clair si le format d'Open5e change", () => {
    const fireball = find(cache.resources.spells, 'srd-2024_fireball');
    expect(() => mapSpell({ ...fireball, level: 'three' })).toThrow(/srd-2024_fireball.*level/s);
  });

  it('convertit Boule de feu (sort de référence)', () => {
    const fireball = mapSpell(find(cache.resources.spells, 'srd-2024_fireball'));
    expect(fireball).toMatchObject({
      level: 3,
      school: 'evocation',
      concentration: false,
      classIds: ['srd-2024_sorcerer', 'srd-2024_wizard'],
      data: {
        savingThrow: 'DEX',
        damageRoll: '8d6',
        damageTypes: ['fire'],
        shape: { type: 'sphere', size: 20, unit: 'feet' },
      },
      text: { name: 'Fireball' },
    });
  });

  it("convertit l'Aboleth (monstre de référence), textes à part", () => {
    const aboleth = mapMonster(find(cache.resources.creatures, 'srd-2024_aboleth'));
    expect(aboleth).toMatchObject({
      creatureType: 'aberration',
      size: 'large',
      challengeRating: 10,
      xp: 5900,
      data: {
        armorClass: 17,
        hitPoints: 150,
        hitDice: '20d10+40',
        abilityScores: { STR: 21, DEX: 9, CON: 15, INT: 18, WIS: 15, CHA: 18 },
        savingThrows: { INT: 8, WIS: 6 },
        senses: { darkvisionFt: 120 },
      },
    });
    const tentacle = (aboleth.data.actions as { id: string; attacks: unknown[] }[]).find(
      (a) => a.id === 'srd-2024_aboleth.tentacle',
    );
    expect(tentacle?.attacks).toEqual([
      expect.objectContaining({
        toHit: 9,
        reachFt: 15,
        damage: { dice: '2d6+5', type: 'bludgeoning' },
      }),
    ]);
    // Aucun texte dans data : nom et description de l'action sont dans text.extra.
    expect(JSON.stringify(aboleth.data)).not.toMatch(/Tentacle|tentacle attack/);
    expect(aboleth.text.extra?.actions).toHaveProperty(
      ['srd-2024_aboleth.tentacle', 'name'],
      'Tentacle',
    );
  });

  describe('données des classes pour le moteur de règles (#28, #118)', () => {
    const classData = (key: string) => {
      const entry = mapClass(find(cache.resources.classes, key));
      if (entry.kind !== 'class') throw new Error(`${key} is not a class`);
      // Les champs lus par le moteur (srd.rules.ts).
      return entry.data as unknown as ClassRules;
    };

    it('lit les sauvegardes dans le tableau du SRD, pas dans le champ faux d’Open5e', () => {
      expect(classData('srd-2024_fighter').savingThrows).toEqual(['STR', 'CON']);
      expect(classData('srd-2024_monk').savingThrows).toEqual(['STR', 'DEX']);
      expect(classData('srd-2024_wizard').savingThrows).toEqual(['INT', 'WIS']);
    });

    it('lit les compétences au choix, malgré les fautes de frappe d’Open5e', () => {
      // « In sight » dans le tableau du Magicien, « Na ture » dans celui du Druide.
      expect(classData('srd-2024_wizard').skillChoices).toEqual({
        count: 2,
        options: [
          'arcana',
          'history',
          'insight',
          'investigation',
          'medicine',
          'nature',
          'religion',
        ],
      });
      expect(classData('srd-2024_druid').skillChoices.options).toContain('nature');
      expect(classData('srd-2024_bard').skillChoices).toMatchObject({ count: 3 });
      expect(classData('srd-2024_bard').skillChoices.options).toHaveLength(18);
    });

    it('lit la formation aux armures et la Défense sans armure', () => {
      expect(classData('srd-2024_fighter').armorTraining).toEqual([
        'light',
        'medium',
        'heavy',
        'shield',
      ]);
      expect(classData('srd-2024_wizard').armorTraining).toEqual([]);
      expect(classData('srd-2024_barbarian').unarmoredDefense).toEqual({
        abilities: ['DEX', 'CON'],
        shieldAllowed: true,
      });
      expect(classData('srd-2024_monk').unarmoredDefense).toEqual({
        abilities: ['DEX', 'WIS'],
        shieldAllowed: false,
      });
      expect(classData('srd-2024_fighter').unarmoredDefense).toBeNull();
    });

    it('lit la progression complète du niveau 1 au niveau 20, lignes remises dans l’ordre', () => {
      const wizard = classData('srd-2024_wizard').progression;
      expect(wizard.proficiencyBonus).toEqual([
        2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
      ]);
      expect(wizard.spellSlots?.[0]).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(wizard.spellSlots?.[19]).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
      expect(wizard.cantrips?.slice(0, 4)).toEqual([3, 3, 3, 4]);
      expect(wizard.pactMagic).toBeNull();
      const warlock = classData('srd-2024_warlock').progression;
      expect(warlock.spellSlots).toBeNull();
      expect(warlock.pactMagic?.slots.slice(0, 5)).toEqual([1, 2, 2, 2, 2]);
      expect(warlock.pactMagic?.slotLevel.slice(0, 9)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5]);
      expect(classData('srd-2024_fighter').progression.spellSlots).toBeNull();
    });
  });

  it('range le bouclier à part, pas parmi les armures lourdes comme Open5e', () => {
    const entries = mapCache(cache.resources);
    const shield = entries.find((e) => e.kind === 'item' && e.id === 'srd-2024_shield');
    expect(shield?.data.armor).toMatchObject({ category: 'shield', acBase: 2 });
  });

  it('lit la Ténacité naine et le bonus d’initiative de Vigilant', () => {
    expect(mapSpecies(find(cache.resources.species, 'srd-2024_dwarf')).data.hpBonusPerLevel).toBe(
      1,
    );
    expect(mapSpecies(find(cache.resources.species, 'srd-2024_elf')).data.hpBonusPerLevel).toBe(0);
    const entries = mapCache(cache.resources);
    const feat = (id: string) => entries.find((e) => e.kind === 'feat' && e.id === id)?.data;
    expect(feat('srd-2024_alert')).toMatchObject({ initiativeBonus: 'proficiencyBonus' });
    expect(feat('srd-2024_skilled')).toMatchObject({ initiativeBonus: null });
  });

  it("trouve la caractéristique d'incantation, y compris pour l'Occultiste", () => {
    const ability = (key: string) => {
      const entry = mapClass(find(cache.resources.classes, key));
      return entry.kind === 'class' ? entry.spellcastingAbility : undefined;
    };
    expect(ability('srd-2024_wizard')).toBe('INT');
    expect(ability('srd-2024_warlock')).toBe('CHA');
    expect(ability('srd-2024_fighter')).toBeNull();
  });

  it('relie une sous-classe à sa classe et au niveau où elle est choisie', () => {
    expect(mapClass(find(cache.resources.classes, 'srd-2024_champion'))).toMatchObject({
      kind: 'subclass',
      classId: 'srd-2024_fighter',
      level: 3,
    });
  });

  it("relie un historique à son don d'origine", () => {
    const featIds = new Set(cache.resources.feats.map((f) => f.key));
    expect(
      mapBackground(find(cache.resources.backgrounds, 'srd-2024_acolyte'), featIds),
    ).toMatchObject({
      featId: 'srd-2024_magic-initiate',
      data: {
        abilityScores: ['INT', 'WIS', 'CHA'],
        featOption: 'cleric',
        skillProficiencies: ['insight', 'religion'],
      },
    });
  });

  it('garde la taille par défaut en tête quand une espèce a le choix', () => {
    const human = mapSpecies(find(cache.resources.species, 'srd-2024_human'));
    expect(human).toMatchObject({
      size: 'medium',
      speedFt: 30,
      data: { sizes: ['medium', 'small'] },
    });
  });
});

describe('outils', () => {
  it('convertit les noms de caractéristiques', () => {
    expect(toAbility('Dexterity')).toBe('DEX');
    expect(toAbility(' wisdom ')).toBe('WIS');
    expect(() => toAbility('Luck')).toThrow(SrdMappingError);
  });

  it('dérive un identifiant stable d’un nom', () => {
    expect(slug('Magic Initiate (Cleric)')).toBe('magic-initiate-cleric');
    expect(slug('Elven Lineage')).toBe('elven-lineage');
  });
});
