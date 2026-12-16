<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { STROKE_WIDTH_MAX, type MapObjectStyleDto } from '@epiquest/shared';

const props = defineProps<{ style: MapObjectStyleDto }>();

const emit = defineEmits<{ change: [style: MapObjectStyleDto] }>();

const { t } = useI18n();

const DEFAULT_FILL = '#14213d';

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function update(changes: Partial<MapObjectStyleDto>) {
  emit('change', { ...props.style, ...changes });
}

function onStroke(event: Event) {
  update({ stroke: (event.target as HTMLInputElement).value });
}

function onFillEnabled(event: Event) {
  update({ fill: (event.target as HTMLInputElement).checked ? DEFAULT_FILL : null });
}

function onFill(event: Event) {
  update({ fill: (event.target as HTMLInputElement).value });
}

function onStrokeWidth(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value)) {
    update({ strokeWidth: clamp(value, 0, STROKE_WIDTH_MAX) });
  }
}

function onOpacity(event: Event) {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value)) {
    update({ opacity: clamp(value, 0, 100) / 100 });
  }
}
</script>

<template>
  <fieldset class="style-panel">
    <legend>{{ t('maps.style.title') }}</legend>
    <label class="style-panel__field">
      {{ t('maps.style.stroke') }}
      <input type="color" :value="style.stroke" @change="onStroke" />
    </label>
    <label class="style-panel__field">
      {{ t('maps.style.strokeWidth') }}
      <input
        type="number"
        min="0"
        :max="STROKE_WIDTH_MAX"
        step="1"
        :value="style.strokeWidth"
        @change="onStrokeWidth"
      />
    </label>
    <label class="style-panel__field">
      <input type="checkbox" :checked="style.fill !== null" @change="onFillEnabled" />
      {{ t('maps.style.fillEnabled') }}
    </label>
    <label v-if="style.fill !== null" class="style-panel__field">
      {{ t('maps.style.fill') }}
      <input type="color" :value="style.fill" @change="onFill" />
    </label>
    <label class="style-panel__field">
      {{ t('maps.style.opacity') }}
      <input
        type="number"
        min="0"
        max="100"
        step="5"
        :value="Math.round(style.opacity * 100)"
        @change="onOpacity"
      />
    </label>
  </fieldset>
</template>

<style scoped>
.style-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  margin: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
}
.style-panel__field {
  display: flex;
  align-items: center;
  gap: 8px;
}
.style-panel input[type='number'] {
  width: 5em;
}
</style>
