export class AssetNotFoundError extends Error {
  constructor() {
    super('Asset not found');
    this.name = 'AssetNotFoundError';
  }
}

export class UnsupportedImageError extends Error {
  constructor() {
    super('Unsupported image: PNG, JPEG or WebP expected');
    this.name = 'UnsupportedImageError';
  }
}

export class ImageTooLargeError extends Error {
  constructor() {
    super('Image too large');
    this.name = 'ImageTooLargeError';
  }
}
