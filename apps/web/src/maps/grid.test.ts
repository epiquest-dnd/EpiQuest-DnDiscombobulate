import { describe, expect, it } from 'vitest';
import {
  fromPixel,
  gridCells,
  hexCorners,
  hexRound,
  mapPixelSize,
  snap,
  squareGridLines,
  toPixel,
  type Grid,
} from './grid.ts';

const square: Grid = { type: 'square', cellPx: 100, widthCells: 3, heightCells: 2 };
const hex: Grid = { type: 'hex', cellPx: 100, widthCells: 3, heightCells: 2 };

function closeTo(actual: { x: number; y: number }, expected: { x: number; y: number }) {
  expect(actual.x).toBeCloseTo(expected.x);
  expect(actual.y).toBeCloseTo(expected.y);
}

describe('grille carrée', () => {
  it('convertit les cases en pixels et inversement', () => {
    expect(toPixel(square, { x: 1.5, y: 2 })).toEqual({ x: 150, y: 200 });
    expect(fromPixel(square, { x: 150, y: 200 })).toEqual({ x: 1.5, y: 2 });
  });

  it('aimante sur le coin de case le plus proche', () => {
    expect(snap(square, { x: 1.4, y: 2.6 })).toEqual({ x: 1, y: 3 });
  });

  it('calcule la taille de la carte et ses lignes', () => {
    expect(mapPixelSize(square)).toEqual({ width: 300, height: 200 });
    expect(squareGridLines(square)).toHaveLength(4 + 3);
  });
});

describe('grille hexagonale pointe en haut', () => {
  it('place le centre du premier hexagone dans le coin de la carte', () => {
    closeTo(toPixel(hex, { x: 0, y: 0 }), { x: 50, y: 100 / Math.sqrt(3) });
  });

  it('décale une ligne sur deux d’un demi-hexagone', () => {
    const [firstRow, secondRow] = [toPixel(hex, { x: 0, y: 0 }), toPixel(hex, { x: 0, y: 1 })];
    expect(secondRow.x - firstRow.x).toBeCloseTo(50);
    expect(secondRow.y - firstRow.y).toBeCloseTo((1.5 * 100) / Math.sqrt(3));
  });

  it('retrouve les coordonnées axiales depuis les pixels', () => {
    const point = { x: 2.25, y: -1.5 };
    closeTo(fromPixel(hex, toPixel(hex, point)), point);
  });

  it('arrondit au centre de l’hexagone le plus proche', () => {
    expect(hexRound({ x: 0.4, y: 0.4 })).toEqual({ x: 0, y: 1 });
    expect(hexRound({ x: 1.1, y: -0.2 })).toEqual({ x: 1, y: 0 });
    expect(snap(hex, { x: 0.1, y: 0.1 })).toEqual({ x: 0, y: 0 });
  });

  it('a des coins pointe en haut', () => {
    const corners = hexCorners(hex, { x: 0, y: 0 });
    const top = corners.reduce((best, corner) => (corner.y < best.y ? corner : best));
    expect(top.x).toBeCloseTo(50);
    expect(top.y).toBeCloseTo(0);
  });

  it('couvre la carte en lignes décalées, sans dépasser', () => {
    expect(gridCells(hex)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    const size = mapPixelSize(hex);
    const corners = gridCells(hex).flatMap((cell) => hexCorners(hex, cell));
    expect(Math.max(...corners.map((corner) => corner.x))).toBeCloseTo(size.width);
    expect(Math.max(...corners.map((corner) => corner.y))).toBeCloseTo(size.height);
    expect(Math.min(...corners.map((corner) => corner.x))).toBeCloseTo(0);
  });
});
