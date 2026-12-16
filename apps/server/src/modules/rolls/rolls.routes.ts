import { rollInputSchema } from '@epiquest/shared';
import { Router } from 'express';
import { HttpError, validationError } from '../../http/http-error.ts';
import { InvalidExpressionError, type RollsService } from './rolls.service.ts';

export function rollsRoutes(rollsService: RollsService) {
  const router = Router();

  router.post('/', (req, res) => {
    const input = rollInputSchema.safeParse(req.body);
    if (!input.success) {
      throw validationError(input.error, 'rolls.invalidInput');
    }
    try {
      res.json(rollsService.roll(input.data.expression));
    } catch (error) {
      if (error instanceof InvalidExpressionError) {
        const { code, index, length, params, suggestion } = error.detail;
        throw new HttpError(400, 'rolls.invalidExpression', error.message, {
          fields: [
            {
              path: 'expression',
              code: `dice.${code}`,
              params: { ...params, index, length, ...(suggestion ? { suggestion } : {}) },
            },
          ],
          cause: error,
        });
      }
      throw error;
    }
  });

  return router;
}
