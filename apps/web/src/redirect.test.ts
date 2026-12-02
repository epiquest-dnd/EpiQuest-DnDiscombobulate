import { describe, expect, it } from 'vitest';
import { redirectQuery, safeRedirect } from './redirect.ts';

describe('safeRedirect', () => {
  it('garde un chemin du site', () => {
    expect(safeRedirect('/join/K7QM-4XPR')).toBe('/join/K7QM-4XPR');
  });

  it("renvoie vers l'accueil pour une valeur absente ou un autre site", () => {
    for (const value of [
      undefined,
      ['/a', '/b'],
      'https://example.org',
      '//example.org',
      '/\\example.org',
    ]) {
      expect(safeRedirect(value)).toBe('/');
    }
  });
});

describe('redirectQuery', () => {
  it('transmet une redirection valide et ignore les autres', () => {
    expect(redirectQuery({ redirect: '/join/K7QM-4XPR' })).toEqual({ redirect: '/join/K7QM-4XPR' });
    expect(redirectQuery({ redirect: '//example.org' })).toEqual({});
    expect(redirectQuery({})).toEqual({});
  });
});
