import { describe, expect, it } from 'vitest';
import { generateInviteCode, normalizeInviteCode } from './campaigns.invite.ts';

describe('generateInviteCode', () => {
  it('produit deux groupes de 4 caractères sans caractère ambigu', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateInviteCode()).toMatch(/^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
    }
  });

  it('ne produit pas deux fois le même code', () => {
    const codes = new Set(Array.from({ length: 1000 }, generateInviteCode));
    expect(codes.size).toBe(1000);
  });
});

describe('normalizeInviteCode', () => {
  it('ignore la casse, les espaces et les tirets', () => {
    expect(normalizeInviteCode(' k7qm-4xpr ')).toBe('K7QM4XPR');
    expect(normalizeInviteCode('K7QM 4XPR')).toBe('K7QM4XPR');
  });

  it('donne la même forme au code affiché et au code saisi', () => {
    const code = generateInviteCode();
    expect(normalizeInviteCode(code.toLowerCase().replace('-', ' '))).toBe(
      normalizeInviteCode(code),
    );
  });
});
