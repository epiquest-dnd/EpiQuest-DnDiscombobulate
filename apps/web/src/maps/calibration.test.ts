import { MAP_CELL_PX_MAX, MAP_CELL_PX_MIN } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { cellPxFromSpan, nudgeOffset } from './calibration.ts';

describe('nudgeOffset', () => {
  it('décale l’image d’un pas dans la direction demandée', () => {
    expect(nudgeOffset({ x: 1, y: 2 }, 1, 0, 0.5)).toEqual({ x: 1.5, y: 2 });
    expect(nudgeOffset({ x: 1, y: 2 }, 0, -1, 0.5)).toEqual({ x: 1, y: 1.5 });
    expect(nudgeOffset({ x: 0, y: 0 }, -1, 1, 2)).toEqual({ x: -2, y: 2 });
  });

  it('arrondit pour éviter les erreurs de virgule flottante', () => {
    let offset = { x: 0, y: 0 };
    for (let step = 0; step < 3; step++) {
      offset = nudgeOffset(offset, 1, 1, 0.1);
    }
    expect(offset).toEqual({ x: 0.3, y: 0.3 });
    expect(Object.is(nudgeOffset({ x: 0.1, y: 0 }, -1, 0, 0.1).x, 0)).toBe(true);
  });
});

describe('cellPxFromSpan', () => {
  it('déduit la taille d’une case de la longueur mesurée sur plusieurs cases', () => {
    expect(cellPxFromSpan(700, 10)).toBe(70);
  });

  it('reste entre MAP_CELL_PX_MIN et MAP_CELL_PX_MAX', () => {
    expect(cellPxFromSpan(10, 10)).toBe(MAP_CELL_PX_MIN);
    expect(cellPxFromSpan(100_000, 2)).toBe(MAP_CELL_PX_MAX);
  });

  it('donne un entier, comme le demande cellPxSchema', () => {
    expect(cellPxFromSpan(705, 10)).toBe(71);
    expect(Number.isInteger(cellPxFromSpan(333, 7))).toBe(true);
  });
});
