import { describe, expect, it } from 'vitest';
import type { RulesRepository } from './rules.repository.ts';
import { RulesService, RulesUnavailableError } from './rules.service.ts';
import type { RulesRows } from './srd.rules.ts';

// Cache des données de règles : chargées une fois, rechargées seulement après un nouvel import.

const rows = (classId: string): RulesRows => ({
  classes: [
    {
      id: classId,
      hitDie: 10,
      spellcastingAbility: null,
      data: { savingThrows: [], skillChoices: { count: 0, options: [] }, features: [] },
    },
  ],
  subclasses: [],
  species: [],
  backgrounds: [],
  feats: [],
  items: [],
});

function fakeRepository(importId: string | null) {
  const repository = {
    importId,
    loads: 0,
    latestImportId: async () => repository.importId,
    loadRows: async () => {
      repository.loads++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return rows(`class-of-${repository.importId}`);
    },
  };
  return repository satisfies RulesRepository;
}

describe('RulesService', () => {
  it('charge les règles une fois, puis sert la copie en mémoire', async () => {
    const repository = fakeRepository('import-1');
    const service = new RulesService(repository);
    const first = await service.lookup();
    const second = await service.lookup();
    expect(second).toBe(first);
    expect(repository.loads).toBe(1);
  });

  it('recharge après un nouvel import', async () => {
    const repository = fakeRepository('import-1');
    const service = new RulesService(repository);
    expect((await service.lookup()).class('class-of-import-1')).toBeDefined();
    repository.importId = 'import-2';
    expect((await service.lookup()).class('class-of-import-2')).toBeDefined();
    expect(repository.loads).toBe(2);
  });

  it('un seul chargement pour des requêtes simultanées', async () => {
    const repository = fakeRepository('import-1');
    const service = new RulesService(repository);
    await Promise.all([service.lookup(), service.lookup(), service.lookup()]);
    expect(repository.loads).toBe(1);
  });

  it('erreur explicite si le SRD n’a jamais été importé', async () => {
    await expect(new RulesService(fakeRepository(null)).lookup()).rejects.toBeInstanceOf(
      RulesUnavailableError,
    );
  });
});
