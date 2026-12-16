<script setup lang="ts">
import { signed } from '../character-sheet.ts';
import VisuallyHidden from './VisuallyHidden.vue';

// Valeur de la fiche qu'on peut lancer : un vrai bouton, donc utilisable au clavier.
defineProps<{
  label: string;
  modifier: number;
  /** Précision lue par les lecteurs d'écran quand le libellé seul est ambigu (« Strength »). */
  context?: string;
}>();
</script>

<template>
  <button type="button" class="roll-button">
    <VisuallyHidden v-if="context">{{ context }}&nbsp;</VisuallyHidden>
    <span class="roll-button__label">{{ label }}</span>
    <span v-if="$slots.default" class="roll-button__detail"><slot /></span>
    <span class="roll-button__modifier">{{ signed(modifier) }}</span>
  </button>
</template>

<style scoped>
.roll-button {
  position: relative;
  box-sizing: border-box;
  width: 100%;
  min-height: var(--eq-target-min);
  padding: var(--eq-space-2) var(--eq-space-3);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--eq-space-1) var(--eq-space-2);
  border: 1px solid var(--p-surface-500);
  border-radius: 8px;
  background: var(--p-surface-0);
  color: var(--p-surface-900);
  font: inherit;
  text-align: start;
  cursor: pointer;
  /* Le bandeau des jets, collé en bas, ne doit jamais masquer le bouton qui a le focus. */
  scroll-margin-block: 24px 200px;
}
.roll-button:hover {
  border-color: var(--p-surface-900);
  background: var(--p-surface-100);
}
.roll-button:focus-visible {
  outline: 3px solid var(--p-surface-900);
  outline-offset: 2px;
}
.roll-button__label {
  font-weight: 600;
}
.roll-button__detail {
  color: var(--p-surface-500);
  font-size: var(--eq-text-sm);
}
.roll-button__modifier {
  margin-inline-start: auto;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
