import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ISSUE_CODES, issueMessage } from './characters.messages.ts';

// Chaque code de problème que le moteur peut produire a un message lisible.

const engineSource = readFileSync(
  fileURLToPath(
    new URL('../../../../../packages/rules-engine/src/character/compute.ts', import.meta.url),
  ),
  'utf8',
);

describe('messages des problèmes de brouillon', () => {
  it('couvrent tous les codes du moteur', () => {
    const codes = [...new Set(engineSource.match(/'character\.\w+'/g)?.map((c) => c.slice(1, -1)))];
    expect(codes.length).toBeGreaterThan(15);
    expect(codes.filter((code) => !ISSUE_CODES.includes(code))).toEqual([]);
  });

  it('ont aussi un texte dans l’interface web', () => {
    const locale = JSON.parse(
      readFileSync(
        fileURLToPath(new URL('../../../../web/src/locales/en.json', import.meta.url)),
        'utf8',
      ),
    ) as { character: Record<string, unknown> };
    const missing = ISSUE_CODES.filter((code) => !locale.character[code.split('.')[1]!]);
    expect(missing).toEqual([]);
  });

  it('remplacent les paramètres', () => {
    expect(
      issueMessage({
        path: 'size',
        code: 'character.sizeNotAvailable',
        params: { allowed: 'medium' },
      }),
    ).toBe('Sizes available for this species: medium.');
  });

  it('retombent sur le code pour un code inconnu', () => {
    expect(issueMessage({ path: 'x', code: 'character.somethingNew' })).toBe(
      'character.somethingNew',
    );
  });
});
