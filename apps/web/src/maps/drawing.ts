import {
  type PointDto,
  POLYGON_MAX_POINTS,
  POLYGON_MIN_POINTS,
  type ShapeDto,
} from '@epiquest/shared';
import { PolygonTooSmallError } from './drawing.errors.ts';
import { fromPixel, type Grid, lengthFromPixel, snap, toPixel } from './grid.ts';

export type RectShape = Extract<ShapeDto, { kind: 'rect' }>;
export type PolygonShape = Extract<ShapeDto, { kind: 'polygon' }>;

export function rectFromDrag(
  grid: Grid,
  from: PointDto,
  to: PointDto,
  snapToGrid: boolean,
): RectShape | null {
  if (snapToGrid) {
    from = toPixel(grid, snap(grid, fromPixel(grid, from)));
    to = toPixel(grid, snap(grid, fromPixel(grid, to)));
  }
  const x = Math.min(from.x, to.x);
  const y = Math.min(from.y, to.y);
  const width = lengthFromPixel(grid, Math.abs(to.x - from.x));
  const height = lengthFromPixel(grid, Math.abs(to.y - from.y));
  const pos = fromPixel(grid, { x, y });

  return width <= 0 || height <= 0 ? null : { kind: 'rect', ...pos, width, height, rotation: 0 };
}

export function moveShape(shape: ShapeDto, delta: PointDto): ShapeDto {
  switch (shape.kind) {
    case 'rect':
      return { ...shape, x: shape.x + delta.x, y: shape.y + delta.y };
    case 'polygon':
      return {
        ...shape,
        points: shape.points.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y })),
      };
  }
}

export type PolygonDraft = { points: PointDto[] };

export function addPoint(draft: PolygonDraft, point: PointDto): PolygonDraft {
  if (draft.points.length >= POLYGON_MAX_POINTS) {
    return draft;
  }
  return { points: [...draft.points, point] };
}

export function removeLastPoint(draft: PolygonDraft): PolygonDraft {
  return { points: draft.points.slice(0, -1) };
}

export function canClose(draft: PolygonDraft): boolean {
  return draft.points.length >= POLYGON_MIN_POINTS;
}

export function closePolygon(draft: PolygonDraft): PolygonShape {
  if (!canClose(draft)) {
    throw new PolygonTooSmallError();
  }
  return { kind: 'polygon', points: [...draft.points] };
}
