import {
  characterComputationSchema,
  rollResultSchema,
  type CharacterComputation,
  type CharacterDraftInput,
  type RollResult,
} from '@epiquest/shared';
import { apiRequest } from './client.ts';

export async function computeCharacter(draft: CharacterDraftInput): Promise<CharacterComputation> {
  return characterComputationSchema.parse(
    await apiRequest('/characters/compute', { method: 'POST', body: draft }),
  );
}

export async function rollDice(expression: string): Promise<RollResult> {
  return rollResultSchema.parse(
    await apiRequest('/rolls', { method: 'POST', body: { expression } }),
  );
}
