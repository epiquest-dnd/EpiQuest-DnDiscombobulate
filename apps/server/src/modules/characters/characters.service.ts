import { performance } from 'node:perf_hooks';
import { characterChoices, computeCharacter } from '@epiquest/rules-engine';
import type { CharacterComputation, CharacterDraft } from '@epiquest/shared';
import type { RulesService } from '../srd/rules.service.ts';
import { issueMessage } from './characters.messages.ts';

// API du moteur de règles (issue #29) : brouillon → fiche calculée, problèmes, choix possibles.
// Le calcul reste dans packages/rules-engine (ADR-0003) ; ce service lui fournit les données de
// règles et met en forme la réponse.

export type ComputeTimings = { rulesMs: number; engineMs: number };

export class CharactersService {
  private readonly rules: RulesService;

  constructor(rules: RulesService) {
    this.rules = rules;
  }

  async compute(
    draft: CharacterDraft,
  ): Promise<{ result: CharacterComputation; timings: ComputeTimings }> {
    const start = performance.now();
    const rules = await this.rules.lookup();
    const loaded = performance.now();

    const { sheet, issues } = computeCharacter(draft, rules);
    const choices = characterChoices(draft, rules);
    const done = performance.now();

    return {
      result: {
        sheet,
        issues: issues.map((issue) => ({ ...issue, message: issueMessage(issue) })),
        choices,
        complete:
          sheet !== null && issues.length === 0 && Boolean(draft.speciesId && draft.backgroundId),
      },
      timings: { rulesMs: loaded - start, engineMs: done - loaded },
    };
  }
}
