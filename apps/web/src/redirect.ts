import type { LocationQuery } from 'vue-router';

export function safeRedirect(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\')
    ? value
    : '/';
}

export function redirectQuery(query: LocationQuery): { redirect?: string } {
  const target = safeRedirect(query.redirect);
  return target === '/' ? {} : { redirect: target };
}
