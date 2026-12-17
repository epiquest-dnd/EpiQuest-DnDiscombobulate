import { describe, expect, it } from 'vitest';
import { EditorHistory, type EditorCommand } from './editor-history.ts';

function counter() {
  const state = { value: 0 };
  const command = (amount: number): EditorCommand => ({
    label: { key: 'test', params: { amount } },
    apply: async () => {
      state.value += amount;
    },
    revert: async () => {
      state.value -= amount;
    },
  });
  return { state, command };
}

describe('EditorHistory', () => {
  it('applique une commande et permet de l’annuler', async () => {
    const { state, command } = counter();
    const history = new EditorHistory();
    const add = command(5);
    await history.run(add);
    expect(state.value).toBe(5);
    expect(history.canUndo).toBe(true);
    expect(await history.undo()).toBe(add);
    expect(state.value).toBe(0);
    expect(history.canUndo).toBe(false);
  });

  it('refait une commande annulée', async () => {
    const { state, command } = counter();
    const history = new EditorHistory();
    await history.run(command(5));
    await history.undo();
    expect(history.canRedo).toBe(true);
    await history.redo();
    expect(state.value).toBe(5);
    expect(history.canRedo).toBe(false);
    expect(history.canUndo).toBe(true);
  });

  it('oublie les commandes à refaire quand une nouvelle commande est lancée', async () => {
    const { state, command } = counter();
    const history = new EditorHistory();
    await history.run(command(5));
    await history.undo();
    await history.run(command(2));
    expect(history.canRedo).toBe(false);
    expect(await history.redo()).toBeNull();
    expect(state.value).toBe(2);
  });

  it('ne garde que les `limit` dernières commandes', async () => {
    const { state, command } = counter();
    const history = new EditorHistory(2);
    await history.run(command(1));
    await history.run(command(10));
    await history.run(command(100));
    await history.undo();
    await history.undo();
    expect(history.canUndo).toBe(false);
    expect(state.value).toBe(1);
  });

  it('renvoie null quand il n’y a rien à annuler ou à refaire', async () => {
    const history = new EditorHistory();
    expect(await history.undo()).toBeNull();
    expect(await history.redo()).toBeNull();
  });

  it('ne garde pas dans l’historique une commande dont apply échoue', async () => {
    const history = new EditorHistory();
    const failing: EditorCommand = {
      label: { key: 'test', params: {} },
      apply: () => Promise.reject(new Error('offline')),
      revert: () => Promise.resolve(),
    };
    await expect(history.run(failing)).rejects.toThrow('offline');
    expect(history.canUndo).toBe(false);
  });

  it('laisse la commande dans l’historique si revert échoue', async () => {
    const history = new EditorHistory();
    const failing: EditorCommand = {
      label: { key: 'test', params: {} },
      apply: () => Promise.resolve(),
      revert: () => Promise.reject(new Error('offline')),
    };
    await history.run(failing);
    await expect(history.undo()).rejects.toThrow('offline');
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);
  });

  it('laisse la commande à refaire si apply échoue pendant redo', async () => {
    let fail = false;
    const history = new EditorHistory();
    const flaky: EditorCommand = {
      label: { key: 'test', params: {} },
      apply: () => (fail ? Promise.reject(new Error('offline')) : Promise.resolve()),
      revert: () => Promise.resolve(),
    };
    await history.run(flaky);
    await history.undo();
    fail = true;
    await expect(history.redo()).rejects.toThrow('offline');
    expect(history.canRedo).toBe(true);
  });

  it('vide l’historique', async () => {
    const { command } = counter();
    const history = new EditorHistory();
    await history.run(command(1));
    await history.run(command(1));
    await history.undo();
    history.clear();
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });
});
