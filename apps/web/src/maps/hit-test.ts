import type { MapObjectDto, ObjectLayerKindDto, PointDto } from '@epiquest/shared';
import type { Grid } from './grid.ts';
import { shapeOutline } from './shapes.ts';

export function pointInPolygon(point: PointDto, polygon: PointDto[]): boolean {
  let previous = polygon.at(-1);
  if (!previous) {
    return false;
  }
  let inside = false;
  for (const current of polygon) {
    const crosses =
      current.y > point.y !== previous.y > point.y &&
      point.x <
        current.x + ((point.y - current.y) * (previous.x - current.x)) / (previous.y - current.y);
    if (crosses) {
      inside = !inside;
    }
    previous = current;
  }
  return inside;
}

export function objectAt(
  grid: Grid,
  objects: MapObjectDto[],
  layer: ObjectLayerKindDto,
  pixel: PointDto,
): MapObjectDto | null {
  for (let i = objects.length - 1; i >= 0; i--) {
    const object = objects[i];
    if (!object || object.layer !== layer) {
      continue;
    }
    if (pointInPolygon(pixel, shapeOutline(grid, object.shape))) {
      return object;
    }
  }
  return null;
}
