import type { Translatable } from '../api/errors.ts';

export type EditorCommand = {
  label: Translatable;
  apply(): Promise<void>;
  revert(): Promise<void>;
};

export class EditorHistory {
  private readonly limit: number;
  private readonly done: EditorCommand[] = [];
  private readonly undone: EditorCommand[] = [];

  constructor(limit = 100) {
    this.limit = limit;
  }

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  async run(command: EditorCommand): Promise<void> {
    await command.apply();
    this.done.push(command);
    if (this.done.length > this.limit) {
      this.done.shift();
    }
    this.undone.length = 0;
  }

  async undo(): Promise<EditorCommand | null> {
    const command = this.done.pop();
    if (!command) {
      return null;
    }
    try {
      await command.revert();
    } catch (failure) {
      this.done.push(command);
      throw failure;
    }
    this.undone.push(command);
    return command;
  }

  async redo(): Promise<EditorCommand | null> {
    const command = this.undone.pop();
    if (!command) {
      return null;
    }
    try {
      await command.apply();
    } catch (failure) {
      this.undone.push(command);
      throw failure;
    }
    this.done.push(command);
    return command;
  }

  clear(): void {
    this.done.length = 0;
    this.undone.length = 0;
  }
}
