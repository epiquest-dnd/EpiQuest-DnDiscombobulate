import type { MapObjectStyleDto, PointDto, ShapeDto } from '@epiquest/shared';
import { lengthToPixel, toPixel, type Grid } from './grid.ts';

function rotate(point: PointDto, center: PointDto, degrees: number): PointDto {
  const angle = (degrees * Math.PI) / 180;
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    y: center.y + dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

export function shapeOutline(grid: Grid, shape: ShapeDto): PointDto[] {
  if (shape.kind === 'polygon') {
    return shape.points.map((point) => toPixel(grid, point));
  }
  const origin = toPixel(grid, shape);
  const width = lengthToPixel(grid, shape.width);
  const height = lengthToPixel(grid, shape.height);
  const center = { x: origin.x + width / 2, y: origin.y + height / 2 };
  return [
    origin,
    { x: origin.x + width, y: origin.y },
    { x: origin.x + width, y: origin.y + height },
    { x: origin.x, y: origin.y + height },
  ].map((corner) => rotate(corner, center, shape.rotation));
}

export const DEFAULT_STYLE: MapObjectStyleDto = {
  stroke: '#f2a900',
  fill: null,
  strokeWidth: 2,
  opacity: 1,
};
