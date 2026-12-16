<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ObjectLayerKindDto } from '@epiquest/shared';
import { EDITOR_TOOLS, type EditorTool } from './editor-tools.ts';

defineProps<{
  tool: EditorTool;
  layer: ObjectLayerKindDto;
  canUndo: boolean;
  canRedo: boolean;
  hasSelection: boolean;
}>();

const emit = defineEmits<{
  'update:tool': [tool: EditorTool];
  'update:layer': [layer: ObjectLayerKindDto];
  undo: [];
  redo: [];
  bringForward: [];
  sendBackward: [];
  deleteSelection: [];
}>();

const { t } = useI18n();

const LAYERS: ObjectLayerKindDto[] = ['background', 'decor', 'gm'];

const SHORTCUTS: Record<EditorTool, string> = {
  select: 'V',
  rect: 'R',
  polygon: 'P',
  pan: 'H',
};
</script>

<template>
  <div class="toolbar" role="toolbar" :aria-label="t('maps.toolbar.label')">
    <div class="toolbar__tools" role="radiogroup" :aria-label="t('maps.toolbar.tool')">
      <label
        v-for="name in EDITOR_TOOLS"
        :key="name"
        class="toolbar__tool"
        :class="{ 'toolbar__tool--active': tool === name }"
      >
        <input
          class="toolbar__radio"
          type="radio"
          name="editor-tool"
          :value="name"
          :checked="tool === name"
          :aria-keyshortcuts="SHORTCUTS[name]"
          @change="emit('update:tool', name)"
        />
        <svg v-if="name === 'select'" class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 3l14 8-6 2-2 6z" />
        </svg>
        <svg
          v-else-if="name === 'rect'"
          class="toolbar__icon"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <rect x="4" y="6" width="16" height="12" rx="1" />
        </svg>
        <svg
          v-else-if="name === 'polygon'"
          class="toolbar__icon"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M12 3l9 7-3.5 10h-11L3 10z" />
        </svg>
        <svg v-else class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"
          />
        </svg>
        {{ t(`maps.tools.${name}`) }}
        <kbd class="toolbar__key" aria-hidden="true">{{ SHORTCUTS[name] }}</kbd>
      </label>
    </div>

    <div class="toolbar__layers" role="radiogroup" :aria-label="t('maps.toolbar.layer')">
      <label
        v-for="name in LAYERS"
        :key="name"
        class="toolbar__layer"
        :class="{ 'toolbar__layer--active': layer === name }"
      >
        <input
          class="toolbar__radio"
          type="radio"
          name="editor-layer"
          :value="name"
          :checked="layer === name"
          @change="emit('update:layer', name)"
        />
        {{ t(`maps.layers.${name}`) }}
      </label>
    </div>

    <div class="toolbar__spacer" />

    <div class="toolbar__group" role="group" :aria-label="t('maps.toolbar.history')">
      <button
        type="button"
        class="toolbar__icon-button"
        :aria-label="t('maps.toolbar.undo')"
        :title="t('maps.toolbar.undo')"
        aria-keyshortcuts="Control+Z"
        :disabled="!canUndo"
        @click="emit('undo')"
      >
        <svg class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h11a5 5 0 010 10h-3" />
        </svg>
      </button>
      <button
        type="button"
        class="toolbar__icon-button"
        :aria-label="t('maps.toolbar.redo')"
        :title="t('maps.toolbar.redo')"
        aria-keyshortcuts="Control+Y"
        :disabled="!canRedo"
        @click="emit('redo')"
      >
        <svg class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H9a5 5 0 000 10h3" />
        </svg>
      </button>
    </div>

    <div
      class="toolbar__group toolbar__group--selection"
      role="group"
      :aria-label="t('maps.toolbar.selection')"
    >
      <button
        type="button"
        class="toolbar__icon-button"
        :aria-label="t('maps.toolbar.sendBackward')"
        :title="t('maps.toolbar.sendBackward')"
        aria-keyshortcuts="["
        :disabled="!hasSelection"
        @click="emit('sendBackward')"
      >
        <svg class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="9" y="9" width="11" height="11" rx="1" />
          <path d="M15 5H5v10" stroke-dasharray="2 2" />
        </svg>
      </button>
      <button
        type="button"
        class="toolbar__icon-button"
        :aria-label="t('maps.toolbar.bringForward')"
        :title="t('maps.toolbar.bringForward')"
        aria-keyshortcuts="]"
        :disabled="!hasSelection"
        @click="emit('bringForward')"
      >
        <svg class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="4" width="11" height="11" rx="1" />
          <path d="M19 9v10H9" stroke-dasharray="2 2" />
        </svg>
      </button>
      <button
        type="button"
        class="toolbar__icon-button toolbar__icon-button--danger"
        :aria-label="t('maps.toolbar.delete')"
        :title="t('maps.toolbar.delete')"
        aria-keyshortcuts="Delete"
        :disabled="!hasSelection"
        @click="emit('deleteSelection')"
      >
        <svg class="toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  padding: 10px 12px;
  background: var(--p-surface-900);
  border: 1px solid var(--p-surface-700);
  border-radius: 12px;
}
.toolbar__tools {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  background: var(--p-surface-950);
  border-radius: 10px;
}
.toolbar__layers,
.toolbar__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.toolbar__group--selection {
  padding-left: 16px;
  border-left: 1px solid var(--p-surface-700);
}
.toolbar__spacer {
  flex-grow: 1;
}
.toolbar__radio {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.toolbar__tool,
.toolbar__layer {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  box-sizing: border-box;
  font-size: 0.875rem;
  color: var(--p-surface-50);
  cursor: pointer;
}
.toolbar__tool {
  padding: 0 12px;
  border-radius: 8px;
  font-weight: 600;
}
.toolbar__tool:hover {
  background: var(--p-surface-800);
}
.toolbar__tool--active,
.toolbar__tool--active:hover {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
.toolbar__layer {
  padding: 0 12px;
  border: 1px solid var(--p-surface-700);
  border-radius: 999px;
  font-weight: 500;
}
.toolbar__layer:hover {
  border-color: var(--p-surface-400);
}
.toolbar__layer--active,
.toolbar__layer--active:hover {
  background: var(--p-surface-50);
  border-color: var(--p-surface-50);
  color: var(--p-surface-900);
}
.toolbar__tool:has(:focus-visible),
.toolbar__layer:has(:focus-visible),
.toolbar__icon-button:focus-visible {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 2px;
}
.toolbar__key {
  font: inherit;
  font-weight: 500;
  opacity: 0.75;
}
.toolbar__icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.toolbar__icon-button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  background: transparent;
  color: var(--p-surface-50);
  border: 1px solid var(--p-surface-700);
  border-radius: 8px;
  cursor: pointer;
}
.toolbar__icon-button:hover:not(:disabled) {
  background: var(--p-surface-800);
}
.toolbar__icon-button--danger {
  color: var(--p-red-300);
  border-color: var(--p-red-700);
}
.toolbar__icon-button:disabled {
  color: var(--p-surface-500);
  border-color: var(--p-surface-800);
  cursor: not-allowed;
}
</style>
