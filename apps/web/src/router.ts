import { createRouter, createWebHistory } from 'vue-router';
import { routes } from 'vue-router/auto-routes';
import { ensureSession } from './session.ts';
export const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async (to) => {
  if (to.meta.public === true) return;
  const user = await ensureSession();
  const guestOnly = to.meta.guestOnly === true;
  if (!user && !guestOnly) return { path: '/login', query: { redirect: to.fullPath } };
  if (user && guestOnly) return { path: '/' };
});
