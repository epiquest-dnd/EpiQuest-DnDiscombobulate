import type { MapObjectDto } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { describeObject } from './describe.ts';

const base: Omit<MapObjectDto, 'shape'> = {
  id: '0193a000-0000-7000-8000-000000000001',
  layer: 'decor',
  assetId: null,
  style: null,
  zIndex: 0,
  label: null,
  createdAt: '2026-12-09T10:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
};

describe('describeObject', () => {
  it('décrit un rectangle par sa taille et sa position', () => {
    expect(
      describeObject({
        ...base,
        shape: { kind: 'rect', x: 1.25, y: 2, width: 3, height: 1.04, rotation: 0 },
      }),
    ).toEqual({ key: 'maps.objects.rect', params: { width: 3, height: 1, x: 1.3, y: 2 } });
  });

  it('décrit un polygone par son nombre de points et son centre', () => {
    expect(
      describeObject({
        ...base,
        assetId: '0193a000-0000-7000-8000-000000000002',
        shape: {
          kind: 'polygon',
          points: [
            { x: 0, y: 0 },
            { x: 3, y: 0 },
            { x: 0, y: 3 },
          ],
        },
      }),
    ).toEqual({ key: 'maps.objects.imagePolygon', params: { count: 3, x: 1, y: 1 } });
  });
});
