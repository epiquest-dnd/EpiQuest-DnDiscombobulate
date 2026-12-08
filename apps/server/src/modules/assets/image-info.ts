import { imageSize } from 'image-size';
import type { AssetMimeType, ImageInfo } from './assets.types.ts';

const MIME_TYPES: Record<string, AssetMimeType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

const ROTATED_ORIENTATIONS = new Set([5, 6, 7, 8]);

export const FILE_EXTENSIONS: Record<AssetMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  let size;
  try {
    size = imageSize(bytes);
  } catch {
    return null;
  }
  const mimeType = size.type ? MIME_TYPES[size.type] : undefined;
  if (!mimeType || !size.width || !size.height) {
    return null;
  }
  const rotated = size.orientation !== undefined && ROTATED_ORIENTATIONS.has(size.orientation);
  return {
    mimeType,
    widthPx: rotated ? size.height : size.width,
    heightPx: rotated ? size.width : size.height,
  };
}
