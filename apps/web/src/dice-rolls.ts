import { ref } from 'vue';
import type { RollResult } from '@epiquest/shared';
import { rollDice } from './api/characters.ts';

export type RollRequest = { label: string; expression: string };
export type RollEntry = { id: number; label: string; result: RollResult };

const HISTORY_SIZE = 10;

/** Jets lancés depuis une fiche, du plus récent au plus ancien. Le serveur tire les dés. */
export function useDiceRolls() {
  const entries = ref<RollEntry[]>([]);
  const failure = ref<unknown>(null);
  const pending = ref(false);
  let nextId = 1;

  async function roll({ label, expression }: RollRequest) {
    // Un double appui ne lance pas deux jets.
    if (pending.value) return;
    pending.value = true;
    failure.value = null;
    try {
      const result = await rollDice(expression);
      entries.value = [{ id: nextId++, label, result }, ...entries.value].slice(0, HISTORY_SIZE);
    } catch (error) {
      failure.value = error;
    } finally {
      pending.value = false;
    }
  }

  return { entries, failure, roll };
}
