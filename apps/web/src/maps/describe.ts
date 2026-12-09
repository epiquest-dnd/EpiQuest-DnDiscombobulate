import type { MapObjectDto } from '@epiquest/shared';
import type { Translatable } from '../api/errors.ts';

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export function describeObject(object: MapObjectDto): Translatable {
  const image = object.assetId !== null;
  if (object.shape.kind === 'rect') {
    return {
      key: image ? 'maps.objects.imageRect' : 'maps.objects.rect',
      params: {
        width: round(object.shape.width),
        height: round(object.shape.height),
        x: round(object.shape.x),
        y: round(object.shape.y),
      },
    };
  }
  const { points } = object.shape;
  return {
    key: image ? 'maps.objects.imagePolygon' : 'maps.objects.polygon',
    params: {
      count: points.length,
      x: round(points.reduce((sum, point) => sum + point.x, 0) / points.length),
      y: round(points.reduce((sum, point) => sum + point.y, 0) / points.length),
    },
  };
}
