import { describe, expect, it } from 'vitest';
import { gifHeader, jpegHeader, pngHeader, webpHeader } from '../../test/images.ts';
import { readImageInfo } from './image-info.ts';

describe('readImageInfo', () => {
  it('reconnaît PNG, JPEG et WebP par leurs octets et lit leurs dimensions', () => {
    expect(readImageInfo(pngHeader(1920, 1080))).toEqual({
      mimeType: 'image/png',
      widthPx: 1920,
      heightPx: 1080,
    });
    expect(readImageInfo(jpegHeader(800, 600))).toEqual({
      mimeType: 'image/jpeg',
      widthPx: 800,
      heightPx: 600,
    });
    expect(readImageInfo(webpHeader(4096, 2048))).toEqual({
      mimeType: 'image/webp',
      widthPx: 4096,
      heightPx: 2048,
    });
  });

  it('refuse les autres formats et les fichiers qui ne sont pas des images', () => {
    expect(readImageInfo(gifHeader(10, 10))).toBeNull();
    expect(readImageInfo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(readImageInfo(Buffer.from('not an image at all'))).toBeNull();
    expect(readImageInfo(new Uint8Array())).toBeNull();
  });
});
