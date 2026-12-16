<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Message from 'primevue/message';
import type { RollResult } from '@epiquest/shared';
import { apiErrorMessage } from '../api/errors.ts';
import { signed } from '../character-sheet.ts';
import type { RollEntry } from '../dice-rolls.ts';

const props = defineProps<{ entries: RollEntry[]; failure: unknown }>();
const { t } = useI18n();

const latest = computed(() => props.entries[0]);
const older = computed(() => props.entries.slice(1));
const error = computed(() => {
  if (!props.failure) return null;
  const { key, params } = apiErrorMessage(props.failure);
  return t(key, params);
});

/** Total sans « + », avec un vrai signe moins s'il est négatif. */
function plain(value: number): string {
  return value < 0 ? signed(value) : String(value);
}

/** « d20: 4 (dropped), 17 · +5 » : tous les dés, et lesquels ne comptent pas. */
function detail({ terms }: RollResult): string {
  return terms
    .map((term) => {
      if (term.type === 'constant') return signed(term.sign * term.value);
      const dice = term.dice
        .map((die) => (die.kept ? String(die.value) : t('rolls.dropped', { value: die.value })))
        .join(', ');
      return `${term.sign < 0 ? '−' : ''}d${term.sides}: ${dice}`;
    })
    .join(' · ');
}

/** Un 20 ou un 1 naturel se dit en toutes lettres, pas par une couleur. */
function natural({ terms }: RollResult): string | null {
  const first = terms[0];
  if (first?.type !== 'dice' || first.sides !== 20) return null;
  const face = first.dice.find((die) => die.kept)?.value;
  if (face === 20) return t('rolls.natural20');
  return face === 1 ? t('rolls.natural1') : null;
}
</script>

<template>
  <section class="roll-log" aria-labelledby="roll-log-title">
    <h2 id="roll-log-title">{{ t('rolls.title') }}</h2>
    <!-- Toujours présent dans la page : le résultat est annoncé sans déplacer le focus. -->
    <div role="status" class="roll-log__latest">
      <p v-if="latest" :key="latest.id">
        <span class="roll-log__label">{{ latest.label }}</span>
        <strong class="roll-log__total">{{ plain(latest.result.total) }}</strong>
        <span class="roll-log__detail">{{ detail(latest.result) }}</span>
        <span v-if="natural(latest.result)" class="roll-log__natural">
          {{ natural(latest.result) }}
        </span>
      </p>
      <p v-else class="roll-log__detail">{{ t('rolls.empty') }}</p>
    </div>
    <Message v-if="error" severity="error">{{ error }}</Message>
    <details v-if="older.length > 0" class="roll-log__older">
      <summary>{{ t('rolls.previous', { count: older.length }, older.length) }}</summary>
      <ol>
        <li v-for="entry in older" :key="entry.id">
          {{ entry.label }} <strong>{{ plain(entry.result.total) }}</strong>
          <span class="roll-log__detail">&nbsp;({{ detail(entry.result) }})</span>
        </li>
      </ol>
    </details>
  </section>
</template>

<style scoped>
.roll-log {
  position: sticky;
  bottom: 0;
  z-index: 1;
  box-sizing: border-box;
  max-height: 40vh;
  overflow-y: auto;
  padding: var(--eq-space-3) var(--eq-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-2);
  border: 2px solid var(--p-primary-color);
  border-radius: var(--eq-radius);
  background: var(--p-surface-950);
}
.roll-log h2 {
  margin: 0;
  font-size: var(--eq-text-md);
}
.roll-log p {
  margin: 0;
}
.roll-log__latest p {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--eq-space-1) var(--eq-space-3);
}
.roll-log__label,
.roll-log__natural {
  font-weight: 600;
}
.roll-log__natural {
  padding: 0 var(--eq-space-2);
  border: 1px solid currentcolor;
  border-radius: 6px;
}
.roll-log__total {
  font-size: var(--eq-text-2xl);
  line-height: 1;
}
.roll-log__detail {
  color: var(--p-text-muted-color);
}
.roll-log__older summary {
  width: fit-content;
  min-height: 24px;
  cursor: pointer;
}
.roll-log__older summary:focus-visible {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 2px;
}
.roll-log__older ol {
  margin: var(--eq-space-2) 0 0;
  padding-inline-start: var(--eq-space-5);
}
</style>
