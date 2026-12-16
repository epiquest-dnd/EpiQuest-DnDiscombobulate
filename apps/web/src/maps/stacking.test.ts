import type { MapObjectDto, ObjectLayerKindDto } from '@epiquest/shared';
import { describe, expect, it } from 'vitest';
import { bringForward, compareStacking, sendBackward } from './stacking.ts';

function mapObject(
  id: string,
  zIndex: number,
  createdAt = '2026-12-09T10:00:00.000Z',
  layer: ObjectLayerKindDto = 'decor',
): MapObjectDto {
  return {
    id,
    layer,
    assetId: null,
    shape: { kind: 'rect', x: 0, y: 0, width: 1, height: 1, rotation: 0 },
    style: null,
    zIndex,
    label: null,
    createdAt,
    updatedAt: createdAt,
  };
}

const bottom = mapObject('a', 0);
const top = mapObject('b', 3);

describe('bringForward / sendBackward', () => {
  it('donne le zIndex qui passe l’objet au-dessus du suivant dans son calque', () => {
    expect(bringForward([top, bottom], 'a')).toBe(4);
  });

  it('donne le zIndex qui passe l’objet sous le précédent dans son calque', () => {
    expect(sendBackward([top, bottom], 'b')).toBe(-1);
  });

  it('ignore les objets des autres calques', () => {
    const gm = mapObject('g', 1, undefined, 'gm');
    expect(bringForward([bottom, gm, top], 'a')).toBe(4);
    expect(sendBackward([bottom, gm, top], 'b')).toBe(-1);
    expect(bringForward([bottom, gm, top], 'g')).toBeNull();
  });

  it('renvoie null quand l’objet est déjà tout en haut ou tout en bas', () => {
    expect(bringForward([bottom, top], 'b')).toBeNull();
    expect(sendBackward([bottom, top], 'a')).toBeNull();
    expect(bringForward([bottom, top], 'inconnu')).toBeNull();
    expect(sendBackward([bottom, top], 'inconnu')).toBeNull();
  });

  it('départage les zIndex égaux comme le serveur (createdAt puis id)', () => {
    const older = mapObject('z', 0, '2026-12-09T10:00:00.000Z');
    const newer = mapObject('a', 0, '2026-12-09T11:00:00.000Z');
    expect(bringForward([newer, older], 'z')).toBe(1);
    expect(bringForward([newer, older], 'a')).toBeNull();

    const sameTime = [mapObject('b', 0), mapObject('a', 0)];
    expect(bringForward(sameTime, 'a')).toBe(1);
    expect(sendBackward(sameTime, 'b')).toBe(-1);
  });

  it('ne modifie pas le tableau reçu', () => {
    const objects = [top, bottom];
    bringForward(objects, 'a');
    expect(objects).toEqual([top, bottom]);
  });
});

describe('compareStacking', () => {
  it('trie par zIndex, puis createdAt, puis id', () => {
    const objects = [
      mapObject('c', 1),
      mapObject('b', 0, '2026-12-09T11:00:00.000Z'),
      mapObject('a', 0, '2026-12-09T11:00:00.000Z'),
      mapObject('d', 0, '2026-12-09T09:00:00.000Z'),
    ];
    expect([...objects].sort(compareStacking).map((object) => object.id)).toEqual([
      'd',
      'a',
      'b',
      'c',
    ]);
  });
});
