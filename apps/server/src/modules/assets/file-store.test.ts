import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiskFileStore } from './file-store.ts';

let dir: string;
let store: DiskFileStore;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'epiquest-uploads-'));
  store = new DiskFileStore(path.join(dir, 'uploads'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('DiskFileStore', () => {
  it('écrit, relit et supprime un fichier, sans laisser de fichier temporaire', async () => {
    await store.save('abc123.png', Buffer.from('image'));

    expect(Buffer.from((await store.read('abc123.png'))!).toString()).toBe('image');
    expect(await readdir(path.join(dir, 'uploads'))).toEqual(['abc123.png']);

    await store.remove('abc123.png');
    expect(await store.read('abc123.png')).toBeNull();
    await expect(store.remove('abc123.png')).resolves.toBeUndefined();
  });

  it('refuse un nom qui sortirait du dossier', async () => {
    await expect(store.save('../escape.png', Buffer.from('x'))).rejects.toThrow(
      'Invalid file name',
    );
    await expect(store.read('sub/dir.png')).rejects.toThrow('Invalid file name');
  });
});
