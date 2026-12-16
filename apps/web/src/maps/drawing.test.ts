import { POLYGON_MAX_POINTS, POLYGON_MIN_POINTS, shapeSchema } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import {
  addPoint,
  canClose,
  closePolygon,
  moveShape,
  rectFromDrag,
  removeLastPoint,
  type PolygonDraft,
  type PolygonShape,
  type RectShape,
} from './drawing.ts';
import { PolygonTooSmallError } from './drawing.errors.ts';
import { toPixel, type Grid } from './grid.ts';

const square: Grid = { type: 'square', cellPx: 50, widthCells: 10, heightCells: 10 };
const hex: Grid = { type: 'hex', cellPx: 100, widthCells: 10, heightCells: 10 };

function expectRect(actual: RectShape | null, expected: Omit<RectShape, 'kind' | 'rotation'>) {
  expect(actual).not.toBeNull();
  expect(actual?.kind).toBe('rect');
  expect(actual?.rotation).toBe(0);
  expect(actual?.x).toBeCloseTo(expected.x);
  expect(actual?.y).toBeCloseTo(expected.y);
  expect(actual?.width).toBeCloseTo(expected.width);
  expect(actual?.height).toBeCloseTo(expected.height);
}

function draftOf(count: number): PolygonDraft {
  return { points: Array.from({ length: count }, (_, i) => ({ x: i, y: i % 2 })) };
}

describe('rectFromDrag', () => {
  it('crée un rectangle quel que soit le sens du glisser', () => {
    const expected = { x: 0, y: 0, width: 2, height: 1 };
    expectRect(rectFromDrag(square, { x: 0, y: 0 }, { x: 100, y: 50 }, false), expected);
    expectRect(rectFromDrag(square, { x: 100, y: 50 }, { x: 0, y: 0 }, false), expected);
    expectRect(rectFromDrag(square, { x: 100, y: 0 }, { x: 0, y: 50 }, false), expected);
    expectRect(rectFromDrag(square, { x: 0, y: 50 }, { x: 100, y: 0 }, false), expected);
  });

  it('renvoie des unités de grille sans aimantation, même hors des cases', () => {
    expectRect(rectFromDrag(square, { x: 10, y: 20 }, { x: 60, y: 120 }, false), {
      x: 0.2,
      y: 0.4,
      width: 1,
      height: 2,
    });
  });

  it('aimante les coins sur la grille quand snapToGrid est vrai', () => {
    expectRect(rectFromDrag(square, { x: 98, y: 3 }, { x: 4, y: 52 }, true), {
      x: 0,
      y: 0,
      width: 2,
      height: 1,
    });
  });

  it('mesure la taille en pixels sur une grille hexagonale', () => {
    const from = toPixel(hex, { x: 0, y: 0 });
    const to = toPixel(hex, { x: 1, y: 1 });
    expectRect(rectFromDrag(hex, from, to, false), {
      x: 0,
      y: 0,
      width: 1.5,
      height: Math.sqrt(3) / 2,
    });
  });

  it('aimante sur les centres des hexagones', () => {
    const from = toPixel(hex, { x: 0, y: 0 });
    const to = toPixel(hex, { x: 1, y: 1 });
    const shaken = (point: { x: number; y: number }) => ({ x: point.x + 7, y: point.y - 5 });
    expectRect(rectFromDrag(hex, shaken(from), shaken(to), true), {
      x: 0,
      y: 0,
      width: 1.5,
      height: Math.sqrt(3) / 2,
    });
  });

  it('renvoie null pour un glisser trop court (largeur ou hauteur nulle)', () => {
    expect(rectFromDrag(square, { x: 40, y: 0 }, { x: 40, y: 100 }, false)).toBeNull();
    expect(rectFromDrag(square, { x: 0, y: 40 }, { x: 100, y: 40 }, false)).toBeNull();
    expect(rectFromDrag(square, { x: 10, y: 10 }, { x: 20, y: 15 }, true)).toBeNull();
  });
});

describe('moveShape', () => {
  it('déplace un rectangle sans changer sa taille ni sa rotation', () => {
    const rect: RectShape = { kind: 'rect', x: 1, y: 2, width: 3, height: 4, rotation: 30 };
    expect(moveShape(rect, { x: 1, y: -1 })).toEqual({
      kind: 'rect',
      x: 2,
      y: 1,
      width: 3,
      height: 4,
      rotation: 30,
    });
    expect(rect).toEqual({ kind: 'rect', x: 1, y: 2, width: 3, height: 4, rotation: 30 });
  });

  it('déplace tous les points d’un polygone', () => {
    const polygon: PolygonShape = {
      kind: 'polygon',
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 0 },
        { x: 1, y: 2 },
      ],
    };
    expect(moveShape(polygon, { x: 0.5, y: 3 })).toEqual({
      kind: 'polygon',
      points: [
        { x: 0.5, y: 3 },
        { x: 2.5, y: 3 },
        { x: 1.5, y: 5 },
      ],
    });
    expect(polygon.points[0]).toEqual({ x: 0, y: 0 });
  });
});

describe('polygone point par point', () => {
  it('ajoute et retire des points sans modifier le brouillon d’origine', () => {
    const empty: PolygonDraft = { points: [] };
    const one = addPoint(empty, { x: 1, y: 1 });
    const two = addPoint(one, { x: 2, y: 1 });
    expect(empty.points).toEqual([]);
    expect(two.points).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    expect(removeLastPoint(two).points).toEqual([{ x: 1, y: 1 }]);
    expect(two.points).toHaveLength(2);
    expect(removeLastPoint(empty).points).toEqual([]);
  });

  it('ne se ferme qu’à partir de POLYGON_MIN_POINTS points', () => {
    expect(canClose(draftOf(POLYGON_MIN_POINTS - 1))).toBe(false);
    expect(canClose(draftOf(POLYGON_MIN_POINTS))).toBe(true);
    expect(() => closePolygon(draftOf(POLYGON_MIN_POINTS - 1))).toThrow(PolygonTooSmallError);
  });

  it('refuse d’ajouter un point au-delà de POLYGON_MAX_POINTS', () => {
    const full = draftOf(POLYGON_MAX_POINTS);
    expect(addPoint(full, { x: 0, y: 0 }).points).toHaveLength(POLYGON_MAX_POINTS);
  });

  it('donne une forme polygon valide pour shapeSchema', () => {
    const draft = draftOf(POLYGON_MIN_POINTS);
    const polygon = closePolygon(draft);
    expect(shapeSchema.parse(polygon)).toEqual(polygon);
    expect(polygon.points).not.toBe(draft.points);
  });
});
