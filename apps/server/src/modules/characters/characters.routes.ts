import { characterDraftSchema } from '@epiquest/shared';
import { Router } from 'express';
import { HttpError, validationError } from '../../http/http-error.ts';
import { RulesUnavailableError } from '../srd/rules.service.ts';
import type { CharactersService } from './characters.service.ts';

// Routes du module characters (ADR-0008). Le même point d'API sert au web (cookie de session)
// et au mobile (jeton porteur) : requireAuth est monté par app.ts.

export function charactersRoutes(charactersService: CharactersService) {
  const router = Router();

  // Brouillon → fiche calculée, problèmes champ par champ, choix encore possibles.
  // Rien n'est enregistré : l'assistant appelle ce point à chaque étape.
  router.post('/compute', async (req, res) => {
    const draft = characterDraftSchema.safeParse(req.body);
    if (!draft.success) {
      throw validationError(draft.error, 'characters.invalidDraft');
    }

    try {
      const { result, timings } = await charactersService.compute(draft.data);
      // Temps de réponse mesuré (issue #29) : visible dans l'onglet Réseau du navigateur.
      res.setHeader(
        'Server-Timing',
        `rules;dur=${timings.rulesMs.toFixed(1)}, engine;dur=${timings.engineMs.toFixed(1)}`,
      );
      res.json(result);
    } catch (error) {
      if (error instanceof RulesUnavailableError) {
        throw new HttpError(503, 'rules.unavailable', error.message, { cause: error });
      }
      throw error;
    }
  });

  return router;
}
