import { describe, expect, it } from 'vitest';
import type { Grid } from './grid.ts';
import { shapeOutline } from './shapes.ts';

const square: Grid = { type: 'square', cellPx: 50, widthCells: 10, heightCells: 10 };
const hex: Grid = { type: 'hex', cellPx: 50, widthCells: 10, heightCells: 10 };

describe('shapeOutline', () => {
  it('donne les quatre coins d’un rectangle en pixels', () => {
    expect(
      shapeOutline(square, { kind: 'rect', x: 1, y: 2, width: 2, height: 1, rotation: 0 }),
    ).toEqual([
      { x: 50, y: 100 },
      { x: 150, y: 100 },
      { x: 150, y: 150 },
      { x: 50, y: 150 },
    ]);
  });

  it('tourne un rectangle autour de son centre', () => {
    const [first] = shapeOutline(square, {
      kind: 'rect',
      x: 0,
      y: 0,
      width: 2,
      height: 2,
      rotation: 90,
    });
    expect(first?.x).toBeCloseTo(100);
    expect(first?.y).toBeCloseTo(0);
  });

  it('garde un rectangle droit sur une grille hexagonale', () => {
    const outline = shapeOutline(hex, {
      kind: 'rect',
      x: 1,
      y: 1,
      width: 2,
      height: 1,
      rotation: 0,
    });
    expect(outline[1]!.y).toBeCloseTo(outline[0]!.y);
    expect(outline[1]!.x - outline[0]!.x).toBeCloseTo(100);
  });

  it('convertit les points d’un polygone', () => {
    expect(
      shapeOutline(square, {
        kind: 'polygon',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 0, y: 1 },
        ],
      }),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 0, y: 50 },
    ]);
  });
});
