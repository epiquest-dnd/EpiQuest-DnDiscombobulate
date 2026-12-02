import { Router } from 'express';
import { HttpError } from '../../http/http-error.ts';
import type { UsersService } from './users.service.ts';

export function usersRoutes(usersService: UsersService) {
  const router = Router();

  router.get('/me', async (_req, res) => {
    const userId: unknown = res.locals.userId;
    if (typeof userId !== 'string') {
      throw new HttpError(401, 'auth.unauthenticated', 'Missing, invalid or expired session');
    }

    const user = await usersService.findById(userId);
    if (!user) {
      throw new HttpError(404, 'users.notFound', 'The user of this session no longer exists');
    }

    res.json(user);
  });

  return router;
}
