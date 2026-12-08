import type { RulesRows } from './srd.rules.ts';

// Accès aux données de règles utiles au moteur (module srd, ADR-0008).

export type RulesRepository = {
  /** Identifiant du dernier import réussi, `null` si la base n'a jamais été importée. */
  latestImportId(): Promise<string | null>;
  loadRows(): Promise<RulesRows>;
};
