import { z } from 'zod';

// Jets de dés (issue #26, docs/technique/des.md §5) : le client envoie une expression, le
// serveur lance les dés et renvoie le détail. Aucun résultat ne vient jamais du client.

export const rollInputSchema = z
  .object({
    /** Notation de dés : `1d20+5`, `d20adv+3`, `4d6kh3`. */
    expression: z.string(),
  })
  .meta({ id: 'RollInput' });

/** Un dé lancé, avec tout ce qui lui est arrivé. */
export const dieResultSchema = z
  .object({
    /** Faces retenues, dans l'ordre : plusieurs si le dé a explosé. */
    faces: z.array(z.int()).min(1),
    /** Faces relancées, qui ne comptent pas. */
    rerolled: z.array(z.int()),
    /** Somme des faces retenues. */
    value: z.int(),
    /** `false` : dé écarté (`kh`, `kl`, avantage…), il ne compte pas dans le total. */
    kept: z.boolean(),
  })
  .meta({ id: 'DieResult' });

const signSchema = z.union([z.literal(1), z.literal(-1)]);

export const rollTermSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('dice'),
    sign: signSchema,
    sides: z.int(),
    dice: z.array(dieResultSchema),
    /** Somme des dés gardés, sans le signe. */
    subtotal: z.int(),
  }),
  z.object({ type: z.literal('constant'), sign: signSchema, value: z.int() }),
]);

export const rollResultSchema = z
  .object({
    expression: z.string(),
    terms: z.array(rollTermSchema),
    total: z.int(),
  })
  .meta({ id: 'RollResult' });

export type RollInput = z.infer<typeof rollInputSchema>;
export type DieResult = z.infer<typeof dieResultSchema>;
export type RollTerm = z.infer<typeof rollTermSchema>;
export type RollResult = z.infer<typeof rollResultSchema>;
