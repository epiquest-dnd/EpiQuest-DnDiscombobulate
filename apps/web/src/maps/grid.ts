import type { GridTypeDto, PointDto } from '@epiquest/shared';

export type Grid = {
  type: GridTypeDto;
  cellPx: number;
  widthCells: number;
  heightCells: number;
};

export type Segment = [PointDto, PointDto];

const SQRT3 = Math.sqrt(3);

function hexSize(grid: Grid) {
  return grid.cellPx / SQRT3;
}

function hexOrigin(grid: Grid): PointDto {
  return { x: grid.cellPx / 2, y: hexSize(grid) };
}

export function toPixel(grid: Grid, point: PointDto): PointDto {
  if (grid.type === 'square') {
    return { x: point.x * grid.cellPx, y: point.y * grid.cellPx };
  }
  const origin = hexOrigin(grid);
  return {
    x: origin.x + grid.cellPx * (point.x + point.y / 2),
    y: origin.y + 1.5 * hexSize(grid) * point.y,
  };
}

export function fromPixel(grid: Grid, pixel: PointDto): PointDto {
  if (grid.type === 'square') {
    return { x: pixel.x / grid.cellPx, y: pixel.y / grid.cellPx };
  }
  const origin = hexOrigin(grid);
  const r = (pixel.y - origin.y) / (1.5 * hexSize(grid));
  return { x: (pixel.x - origin.x) / grid.cellPx - r / 2, y: r };
}

export function lengthToPixel(grid: Grid, cells: number): number {
  return cells * grid.cellPx;
}

export function lengthFromPixel(grid: Grid, pixels: number): number {
  return pixels / grid.cellPx;
}

export function hexRound(point: PointDto): PointDto {
  const s = -point.x - point.y;
  let q = Math.round(point.x);
  let r = Math.round(point.y);
  const roundedS = Math.round(s);
  const dq = Math.abs(q - point.x);
  const dr = Math.abs(r - point.y);
  const ds = Math.abs(roundedS - s);
  if (dq > dr && dq > ds) {
    q = -r - roundedS;
  } else if (dr > ds) {
    r = -q - roundedS;
  }
  return { x: q + 0, y: r + 0 };
}

export function snap(grid: Grid, point: PointDto): PointDto {
  if (grid.type === 'square') {
    return { x: Math.round(point.x), y: Math.round(point.y) };
  }
  return hexRound(point);
}

export function mapPixelSize(grid: Grid): { width: number; height: number } {
  if (grid.type === 'square') {
    return { width: grid.widthCells * grid.cellPx, height: grid.heightCells * grid.cellPx };
  }
  const size = hexSize(grid);
  return {
    width: grid.cellPx * (grid.widthCells + 0.5),
    height: size * (1.5 * grid.heightCells + 0.5),
  };
}

export function offsetToAxial(col: number, row: number): PointDto {
  return { x: col - (row - (row & 1)) / 2, y: row };
}

export function hexCorners(grid: Grid, cell: PointDto): PointDto[] {
  const center = toPixel(grid, cell);
  const size = hexSize(grid);
  return Array.from({ length: 6 }, (unused, index) => {
    const angle = (Math.PI / 180) * (60 * index - 30);
    return { x: center.x + size * Math.cos(angle), y: center.y + size * Math.sin(angle) };
  });
}

export function gridCells(grid: Grid): PointDto[] {
  const cells: PointDto[] = [];
  for (let row = 0; row < grid.heightCells; row += 1) {
    for (let col = 0; col < grid.widthCells; col += 1) {
      cells.push(grid.type === 'square' ? { x: col, y: row } : offsetToAxial(col, row));
    }
  }
  return cells;
}

export function squareGridLines(grid: Grid): Segment[] {
  const { width, height } = mapPixelSize(grid);
  const lines: Segment[] = [];
  for (let col = 0; col <= grid.widthCells; col += 1) {
    const x = col * grid.cellPx;
    lines.push([
      { x, y: 0 },
      { x, y: height },
    ]);
  }
  for (let row = 0; row <= grid.heightCells; row += 1) {
    const y = row * grid.cellPx;
    lines.push([
      { x: 0, y },
      { x: width, y },
    ]);
  }
  return lines;
}
