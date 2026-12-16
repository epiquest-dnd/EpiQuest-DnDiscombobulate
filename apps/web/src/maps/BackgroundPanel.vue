<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Message from 'primevue/message';
import {
  ASSET_CREDIT_MAX_LENGTH,
  ASSET_MIME_TYPES,
  type AssetDto,
  type MapDto,
  type PointDto,
} from '@epiquest/shared';
import { importAsset } from '../api/assets.ts';
import { apiErrorMessage } from '../api/errors.ts';
import { cellPxFromSpan, nudgeOffset } from './calibration.ts';

const props = defineProps<{ campaignId: string; map: MapDto; assets: AssetDto[] }>();

const emit = defineEmits<{
  imported: [asset: AssetDto];
  change: [
    changes: { backgroundAssetId?: string | null; cellPx?: number; backgroundOffset?: PointDto },
  ];
}>();

const { t } = useI18n();

const error = ref<string | null>(null);
const file = ref<File | null>(null);
const credit = ref('');
const importing = ref(false);
const step = ref('0.1');
const spanCells = ref('10');
const spanPx = ref('');

const NUDGES = [
  { key: 'left', dx: -1, dy: 0 },
  { key: 'right', dx: 1, dy: 0 },
  { key: 'up', dx: 0, dy: -1 },
  { key: 'down', dx: 0, dy: 1 },
] as const;

function translate(failure: unknown) {
  const { key, params } = apiErrorMessage(failure);
  return t(key, params);
}

function onBackground(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  emit('change', { backgroundAssetId: value === '' ? null : value });
}

function onFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null;
}

async function submitImport() {
  if (!file.value) return;
  error.value = null;
  importing.value = true;
  try {
    const asset = await importAsset(props.campaignId, file.value, credit.value);
    emit('imported', asset);
    emit('change', { backgroundAssetId: asset.id });
    credit.value = '';
  } catch (failure) {
    error.value = translate(failure);
  } finally {
    importing.value = false;
  }
}

function nudge(dx: number, dy: number) {
  const size = Number(step.value);
  if (!Number.isFinite(size) || size <= 0) return;
  emit('change', { backgroundOffset: nudgeOffset(props.map.backgroundOffset, dx, dy, size) });
}

function calibrate() {
  const cells = Number(spanCells.value);
  const pixels = Number(spanPx.value);
  if (!Number.isFinite(cells) || cells <= 0 || !Number.isFinite(pixels) || pixels <= 0) return;
  emit('change', { cellPx: cellPxFromSpan(pixels, cells) });
}
</script>

<template>
  <fieldset class="background-panel">
    <legend>{{ t('maps.background.title') }}</legend>
    <Message v-if="error" severity="error">{{ error }}</Message>

    <label class="background-panel__field">
      {{ t('maps.background.image') }}
      <select :value="map.backgroundAssetId ?? ''" @change="onBackground">
        <option value="">{{ t('maps.background.none') }}</option>
        <option v-for="asset in assets" :key="asset.id" :value="asset.id">
          {{
            t('maps.background.assetOption', {
              credit: asset.credit,
              width: asset.widthPx,
              height: asset.heightPx,
            })
          }}
        </option>
      </select>
    </label>

    <form class="background-panel__row" @submit.prevent="submitImport">
      <label class="background-panel__field">
        {{ t('maps.background.file') }}
        <input type="file" :accept="ASSET_MIME_TYPES.join(',')" @change="onFile" />
      </label>
      <label class="background-panel__field">
        {{ t('maps.background.credit') }}
        <input
          v-model="credit"
          type="text"
          autocomplete="off"
          :maxlength="ASSET_CREDIT_MAX_LENGTH"
        />
      </label>
      <Button
        type="submit"
        size="small"
        severity="secondary"
        :label="importing ? t('maps.background.importing') : t('maps.background.import')"
        :disabled="!file || importing"
      />
    </form>

    <div
      v-if="map.backgroundAssetId"
      class="background-panel__row"
      role="group"
      :aria-label="t('maps.background.position')"
    >
      <span>{{ t('maps.background.position') }}</span>
      <Button
        v-for="direction in NUDGES"
        :key="direction.key"
        size="small"
        severity="secondary"
        variant="outlined"
        :label="t(`maps.background.nudge.${direction.key}`)"
        @click="nudge(direction.dx, direction.dy)"
      />
      <label class="background-panel__field">
        {{ t('maps.background.step') }}
        <input v-model="step" type="number" min="0.01" step="0.05" />
      </label>
    </div>

    <form v-if="map.backgroundAssetId" class="background-panel__row" @submit.prevent="calibrate">
      <span>{{ t('maps.background.calibrate', { cellPx: map.cellPx }) }}</span>
      <label class="background-panel__field">
        {{ t('maps.background.spanCells') }}
        <input v-model="spanCells" type="number" min="1" step="1" />
      </label>
      <label class="background-panel__field">
        {{ t('maps.background.spanPx') }}
        <input v-model="spanPx" type="number" min="1" step="1" />
      </label>
      <Button
        type="submit"
        size="small"
        severity="secondary"
        :label="t('maps.background.applyCalibration')"
      />
    </form>
  </fieldset>
</template>

<style scoped>
.background-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
}
.background-panel__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}
.background-panel__field {
  display: flex;
  align-items: center;
  gap: 8px;
}
.background-panel input[type='number'] {
  width: 6em;
}
</style>
