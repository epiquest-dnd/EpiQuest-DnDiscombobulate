import type { MapObjectDto, ObjectLayerKindDto, ShapeDto } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import type { Grid } from './grid.ts';
import { objectAt, pointInPolygon } from './hit-test.ts';

const grid: Grid = { type: 'square', cellPx: 50, widthCells: 10, heightCells: 10 };

function mapObject(id: string, layer: ObjectLayerKindDto, shape: ShapeDto): MapObjectDto {
  return {
    id,
    layer,
    assetId: null,
    shape,
    style: null,
    zIndex: 0,
    label: null,
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
  };
}

function rect(x: number, y: number, width: number, height: number, rotation = 0): ShapeDto {
  return { kind: 'rect', x, y, width, height, rotation };
}

const triangle = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 0, y: 100 },
];

const shapeU = [
  { x: 0, y: 0 },
  { x: 30, y: 0 },
  { x: 30, y: 70 },
  { x: 70, y: 70 },
  { x: 70, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

describe('pointInPolygon', () => {
  it('trouve un point à l’intérieur d’un triangle', () => {
    expect(pointInPolygon({ x: 20, y: 20 }, triangle)).toBe(true);
  });

  it('rejette un point à l’extérieur', () => {
    expect(pointInPolygon({ x: 80, y: 80 }, triangle)).toBe(false);
    expect(pointInPolygon({ x: -5, y: 10 }, triangle)).toBe(false);
    expect(pointInPolygon({ x: 10, y: 10 }, [])).toBe(false);
  });

  it('gère un polygone concave', () => {
    expect(pointInPolygon({ x: 50, y: 30 }, shapeU)).toBe(false);
    expect(pointInPolygon({ x: 15, y: 30 }, shapeU)).toBe(true);
    expect(pointInPolygon({ x: 85, y: 30 }, shapeU)).toBe(true);
    expect(pointInPolygon({ x: 50, y: 85 }, shapeU)).toBe(true);
  });
});

describe('objectAt', () => {
  it('renvoie l’objet sous le pointeur sur le calque de travail', () => {
    const table = mapObject('table', 'decor', rect(0, 0, 2, 2));
    expect(objectAt(grid, [table], 'decor', { x: 50, y: 50 })).toBe(table);
  });

  it('trouve un polygone dont les points sont en unités de grille', () => {
    const zone = mapObject('zone', 'decor', {
      kind: 'polygon',
      points: [
        { x: 2, y: 2 },
        { x: 4, y: 2 },
        { x: 2, y: 4 },
      ],
    });
    expect(objectAt(grid, [zone], 'decor', { x: 110, y: 110 })).toBe(zone);
    expect(objectAt(grid, [zone], 'decor', { x: 3, y: 3 })).toBeNull();
  });

  it('ignore les objets des autres calques', () => {
    const table = mapObject('table', 'decor', rect(0, 0, 2, 2));
    expect(objectAt(grid, [table], 'gm', { x: 50, y: 50 })).toBeNull();
  });

  it('renvoie l’objet du dessus quand deux objets se chevauchent', () => {
    const below = mapObject('below', 'decor', rect(0, 0, 2, 2));
    const above = mapObject('above', 'decor', rect(1, 1, 2, 2));
    const otherLayer = mapObject('other', 'gm', rect(0, 0, 4, 4));
    expect(objectAt(grid, [below, above, otherLayer], 'decor', { x: 75, y: 75 })).toBe(above);
    expect(objectAt(grid, [below, above, otherLayer], 'decor', { x: 25, y: 25 })).toBe(below);
  });

  it('tient compte de la rotation d’un rectangle', () => {
    const beam = mapObject('beam', 'decor', rect(0, 1.5, 4, 1, 90));
    expect(objectAt(grid, [beam], 'decor', { x: 100, y: 20 })).toBe(beam);
    expect(objectAt(grid, [beam], 'decor', { x: 180, y: 100 })).toBeNull();
  });

  it('renvoie null sur une zone vide', () => {
    const table = mapObject('table', 'decor', rect(0, 0, 2, 2));
    expect(objectAt(grid, [table], 'decor', { x: 400, y: 400 })).toBeNull();
    expect(objectAt(grid, [], 'decor', { x: 50, y: 50 })).toBeNull();
  });
});
