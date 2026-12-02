import { z } from 'zod';
import { messageSchema } from './message.ts';

// Format unique des erreurs de l'API (issue #25, docs/technique/prise-en-main.md §5).
//
// Le contrat reste le code (ADR-0004) : le web et le mobile affichent sa traduction.
// `message` aide le développeur qui lit une réponse brute ; il n'est jamais affiché à l'utilisateur.

const paramsSchema = z.record(z.string(), z.union([z.string(), z.number()]));

/** Erreur sur un champ de la requête, pour la placer à côté du champ concerné. */
export const fieldErrorSchema = z
  .object({
    /** Chemin du champ, points entre les niveaux : `email`, `levels.0.classId`. */
    path: z.string(),
    /** Code de l'erreur : celui de zod (`too_small`, `invalid_format`…) ou un code métier. */
    code: z.string(),
    params: paramsSchema.optional(),
  })
  .meta({ id: 'FieldError' });

export const apiErrorSchema = messageSchema
  .extend({
    /** Explication en anglais, pour les développeurs. */
    message: z.string(),
    /** Identifiant de la requête, aussi dans l'en-tête `X-Request-Id` et dans les journaux du serveur. */
    requestId: z.string(),
    /** Erreurs par champ, pour une requête invalide. */
    fields: z.array(fieldErrorSchema).optional(),
  })
  .meta({ id: 'ApiError' });

export type FieldError = z.infer<typeof fieldErrorSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
