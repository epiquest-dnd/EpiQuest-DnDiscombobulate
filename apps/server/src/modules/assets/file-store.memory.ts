import type { FileStore } from './file-store.ts';

export class InMemoryFileStore implements FileStore {
  readonly files = new Map<string, Uint8Array>();

  async save(name: string, bytes: Uint8Array) {
    this.files.set(name, bytes);
  }

  async read(name: string) {
    return this.files.get(name) ?? null;
  }

  async remove(name: string) {
    this.files.delete(name);
  }
}
