import { POLYGON_MIN_POINTS } from '@epiquest/shared';

export class PolygonTooSmallError extends Error {
  constructor() {
    super(`Polygon needs at least ${POLYGON_MIN_POINTS} points`);
    this.name = 'PolygonTooSmallError';
  }
}
