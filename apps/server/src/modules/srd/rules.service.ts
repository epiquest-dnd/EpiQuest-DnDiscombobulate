import type { RulesLookup } from '@epiquest/rules-engine';
import type { RulesRepository } from './rules.repository.ts';
import { lookupFromRows } from './srd.rules.ts';

// Données de règles pour le moteur, gardées en mémoire (module srd, ADR-0008).
//
// Elles ne changent qu'avec un import du SRD (au déploiement, ou `npm run srd:import` en local) :
// on les charge une fois, puis on vérifie à chaque demande, par une requête minuscule, que le
// dernier import réussi est toujours le même. Sinon, on recharge.

export class RulesUnavailableError extends Error {
  constructor() {
    super('Rules data has not been imported: run `npm run srd:import`');
    this.name = 'RulesUnavailableError';
  }
}

export class RulesService {
  private readonly repository: RulesRepository;
  private cached: { importId: string; lookup: RulesLookup } | null = null;
  private loading: Promise<RulesLookup> | null = null;

  constructor(repository: RulesRepository) {
    this.repository = repository;
  }

  async lookup(): Promise<RulesLookup> {
    const importId = await this.repository.latestImportId();
    if (!importId) {
      throw new RulesUnavailableError();
    }
    if (this.cached?.importId === importId) {
      return this.cached.lookup;
    }
    // Plusieurs requêtes simultanées pendant un chargement attendent le même chargement.
    this.loading ??= this.repository
      .loadRows()
      .then((rows) => {
        const lookup = lookupFromRows(rows);
        this.cached = { importId, lookup };
        return lookup;
      })
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }
}
