<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { MapObjectDto, PointDto, ShapeDto } from '@epiquest/shared';
import type { Texture } from 'pixi.js';
import type { Grid } from './grid.ts';
import { loadTexture, MapStage, type StagePointerEvent } from './map-stage.ts';

const props = withDefaults(
  defineProps<{
    grid: Grid;
    backgroundAssetId: string | null;
    backgroundOffset: PointDto;
    objects: MapObjectDto[];
    assetUrl: (assetId: string) => string;
    selectedId?: string | null;
    preview?: ShapeDto | null;
    panOnDrag?: boolean;
    interactive?: boolean;
    keyboardPan?: boolean;
  }>(),
  { selectedId: null, preview: null, panOnDrag: true, interactive: false, keyboardPan: true },
);

const emit = defineEmits<{ imageError: []; pointer: [event: StagePointerEvent] }>();

const { t } = useI18n();
const host = ref<HTMLElement | null>(null);
const stage = shallowRef<MapStage | null>(null);
const textures = new Map<string, Texture>();

const PAN_STEP = 64;
const ZOOM_STEP = 1.25;

async function texturesFor(assetIds: (string | null)[]) {
  const missing = [...new Set(assetIds)].filter(
    (assetId): assetId is string => assetId !== null && !textures.has(assetId),
  );
  await Promise.all(
    missing.map(async (assetId) => {
      try {
        textures.set(assetId, await loadTexture(props.assetUrl(assetId)));
      } catch {
        emit('imageError');
      }
    }),
  );
}

async function draw() {
  if (!stage.value) return;
  await texturesFor([props.backgroundAssetId, ...props.objects.map((object) => object.assetId)]);
  const texture = props.backgroundAssetId ? textures.get(props.backgroundAssetId) : undefined;
  stage.value.render({
    grid: props.grid,
    background: texture ? { texture, offset: props.backgroundOffset } : null,
    objects: props.objects,
    textures,
  });
}

function onKeydown(event: KeyboardEvent) {
  const current = stage.value;
  if (!current) return;
  const pan: Record<string, () => void> = props.keyboardPan
    ? {
        ArrowLeft: () => current.panBy(PAN_STEP, 0),
        ArrowRight: () => current.panBy(-PAN_STEP, 0),
        ArrowUp: () => current.panBy(0, PAN_STEP),
        ArrowDown: () => current.panBy(0, -PAN_STEP),
      }
    : {};
  const actions: Record<string, () => void> = {
    ...pan,
    '+': () => current.zoomBy(ZOOM_STEP),
    '=': () => current.zoomBy(ZOOM_STEP),
    '-': () => current.zoomBy(1 / ZOOM_STEP),
    '0': () => current.fit(),
  };
  const action = actions[event.key];
  if (action) {
    event.preventDefault();
    action();
  }
}

onMounted(async () => {
  if (!host.value) return;
  host.value.addEventListener('keydown', onKeydown);
  const created = new MapStage();
  await created.mount(host.value);
  stage.value = created;
  if (props.interactive) {
    created.onPointer((event) => emit('pointer', event));
  }
  created.setPanOnDrag(props.panOnDrag);
  await draw();
  created.setSelection(props.selectedId);
  created.setPreview(props.preview);
});

onBeforeUnmount(() => {
  host.value?.removeEventListener('keydown', onKeydown);
  stage.value?.destroy();
  stage.value = null;
  for (const texture of textures.values()) {
    texture.destroy(true);
  }
  textures.clear();
});

watch(
  () => [props.grid, props.backgroundAssetId, props.backgroundOffset, props.objects],
  () => {
    void draw();
  },
  { deep: true },
);

watch(
  () => props.selectedId,
  (selectedId) => stage.value?.setSelection(selectedId),
);

watch(
  () => props.preview,
  (preview) => stage.value?.setPreview(preview),
  { deep: true },
);

watch(
  () => props.panOnDrag,
  (panOnDrag) => stage.value?.setPanOnDrag(panOnDrag),
);

defineExpose({
  zoomIn: () => stage.value?.zoomBy(ZOOM_STEP),
  zoomOut: () => stage.value?.zoomBy(1 / ZOOM_STEP),
  fit: () => stage.value?.fit(),
});
</script>

<template>
  <div
    ref="host"
    class="map-canvas"
    tabindex="0"
    role="application"
    :aria-label="t('maps.canvas.label')"
    aria-describedby="map-canvas-help"
  >
    <p id="map-canvas-help" class="map-canvas__help">{{ t('maps.canvas.help') }}</p>
  </div>
</template>

<style scoped>
.map-canvas {
  position: relative;
  min-height: 420px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--p-content-border-color);
}
.map-canvas:focus-visible {
  outline: 3px solid var(--p-primary-color);
  outline-offset: 2px;
}
.map-canvas :deep(canvas) {
  display: block;
  touch-action: none;
}
.map-canvas__help {
  position: absolute;
  inset: auto 8px 8px auto;
  margin: 0;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 0.875rem;
  background: color-mix(in srgb, var(--p-content-background) 85%, transparent);
  pointer-events: none;
}
</style>
