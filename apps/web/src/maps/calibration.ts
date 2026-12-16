import { MAP_CELL_PX_MAX, MAP_CELL_PX_MIN, type PointDto } from '@epiquest/shared';

const OFFSET_PRECISION = 10_000;

function roundOffset(value: number): number {
  return Math.round(value * OFFSET_PRECISION) / OFFSET_PRECISION + 0;
}

export function nudgeOffset(offset: PointDto, dx: number, dy: number, step: number): PointDto {
  return { x: roundOffset(offset.x + dx * step), y: roundOffset(offset.y + dy * step) };
}

export function cellPxFromSpan(spanPx: number, cells: number): number {
  const cellPx = Math.round(spanPx / cells);
  return Math.min(MAP_CELL_PX_MAX, Math.max(MAP_CELL_PX_MIN, cellPx));
}
