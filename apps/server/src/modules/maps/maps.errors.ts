export class MapNotFoundError extends Error {
  constructor() {
    super('Map not found');
    this.name = 'MapNotFoundError';
  }
}

export class MapObjectNotFoundError extends Error {
  constructor() {
    super('Map object not found');
    this.name = 'MapObjectNotFoundError';
  }
}
