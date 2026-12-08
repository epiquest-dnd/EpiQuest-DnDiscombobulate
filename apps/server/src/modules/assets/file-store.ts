import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface FileStore {
  save(name: string, bytes: Uint8Array): Promise<void>;
  read(name: string): Promise<Uint8Array | null>;
  remove(name: string): Promise<void>;
}

const SAFE_NAME = /^[a-z0-9]+\.[a-z0-9]+$/;

export class DiskFileStore implements FileStore {
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  async save(name: string, bytes: Uint8Array): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const temporary = this.pathOf(`${randomUUID().replaceAll('-', '')}.tmp`);
    await writeFile(temporary, bytes);
    await rename(temporary, this.pathOf(name));
  }

  async read(name: string): Promise<Uint8Array | null> {
    try {
      return await readFile(this.pathOf(name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async remove(name: string): Promise<void> {
    await rm(this.pathOf(name), { force: true });
  }

  private pathOf(name: string): string {
    if (!SAFE_NAME.test(name)) {
      throw new Error(`Invalid file name: ${name}`);
    }
    return path.join(this.dir, name);
  }
}
