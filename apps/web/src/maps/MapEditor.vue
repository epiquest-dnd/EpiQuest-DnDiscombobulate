<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Message from 'primevue/message';
import type {
  AssetDto,
  MapDetailDto,
  MapDto,
  MapObjectDto,
  ObjectLayerKindDto,
} from '@epiquest/shared';
import { assetUrl, listAssets } from '../api/assets.ts';
import { apiErrorMessage } from '../api/errors.ts';
import BackgroundPanel from './BackgroundPanel.vue';
import { describeObject } from './describe.ts';
import type { EditorContext } from './editor-commands.ts';
import EditorToolbar from './EditorToolbar.vue';
import type { Grid } from './grid.ts';
import MapCanvas from './MapCanvas.vue';
import StylePanel from './StylePanel.vue';
import { useMapEditor } from './use-map-editor.ts';

const props = defineProps<{ campaignId: string; detail: MapDetailDto; isGameMaster: boolean }>();

const { t } = useI18n();

const OBJECT_LAYERS: ObjectLayerKindDto[] = ['background', 'decor', 'gm'];

const root = ref<HTMLElement | null>(null);
const canvas = ref<InstanceType<typeof MapCanvas> | null>(null);
const imageError = ref(false);
const map = ref<MapDto>(props.detail.map);
const objects = ref<MapObjectDto[]>(props.detail.objects);
const assets = ref<AssetDto[]>([]);
const assetsError = ref<string | null>(null);

const context: EditorContext = {
  campaignId: props.campaignId,
  mapId: props.detail.map.id,
  map,
  objects,
  aliases: new Map(),
};

const grid = computed<Grid>(() => ({
  type: map.value.gridType,
  cellPx: map.value.cellPx,
  widthCells: map.value.widthCells,
  heightCells: map.value.heightCells,
}));

const editor = useMapEditor(context, grid);

const objectsByLayer = computed(() =>
  OBJECT_LAYERS.map((layer) => ({
    layer,
    objects: objects.value.filter((object) => object.layer === layer),
  })),
);

const errorMessage = computed(() =>
  editor.error.value ? t(editor.error.value.key, editor.error.value.params) : null,
);

const backgroundCredit = computed(() => creditOf(map.value.backgroundAssetId));

function creditOf(assetId: string | null) {
  return assets.value.find((asset) => asset.id === assetId)?.credit ?? null;
}

function describe(object: MapObjectDto) {
  const { key, params } = describeObject(object);
  const parts = [object.label, t(key, params)];
  const credit = creditOf(object.assetId);
  if (credit) {
    parts.push(t('maps.editor.imageCredit', { credit }));
  }
  return parts.filter((part) => part).join(' — ');
}

function onImported(asset: AssetDto) {
  assets.value = [...assets.value, asset];
}

async function loadAssets() {
  try {
    assets.value = await listAssets(props.campaignId);
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    assetsError.value = t(key, params);
  }
}

function onKeydown(event: KeyboardEvent) {
  if (props.isGameMaster) {
    editor.onKeydown(event);
  }
}

onMounted(() => {
  root.value?.addEventListener('keydown', onKeydown);
  if (props.isGameMaster) {
    void loadAssets();
  }
});
onBeforeUnmount(() => root.value?.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div ref="root" class="map-editor">
    <Message v-if="imageError" severity="warn">{{ t('maps.editor.imageError') }}</Message>
    <Message v-if="errorMessage" severity="error">{{ errorMessage }}</Message>
    <Message v-if="assetsError" severity="error">{{ assetsError }}</Message>

    <template v-if="isGameMaster">
      <EditorToolbar
        v-model:tool="editor.tool.value"
        v-model:layer="editor.layer.value"
        :can-undo="editor.canUndo.value"
        :can-redo="editor.canRedo.value"
        :has-selection="editor.selectedObject.value !== null"
        @undo="editor.undo"
        @redo="editor.redo"
        @bring-forward="editor.bringForward"
        @send-backward="editor.sendBackward"
        @delete-selection="editor.deleteSelection"
      />
    </template>

    <div
      class="map-editor__view-controls"
      role="toolbar"
      :aria-label="t('maps.canvas.viewControls')"
    >
      <Button
        size="small"
        severity="secondary"
        variant="outlined"
        :label="t('maps.canvas.zoomIn')"
        @click="canvas?.zoomIn()"
      />
      <Button
        size="small"
        severity="secondary"
        variant="outlined"
        :label="t('maps.canvas.zoomOut')"
        @click="canvas?.zoomOut()"
      />
      <Button
        size="small"
        severity="secondary"
        variant="outlined"
        :label="t('maps.canvas.fit')"
        @click="canvas?.fit()"
      />
    </div>
    <MapCanvas
      ref="canvas"
      class="map-editor__canvas"
      :grid="grid"
      :background-asset-id="map.backgroundAssetId"
      :background-offset="map.backgroundOffset"
      :objects="objects"
      :asset-url="(assetId) => assetUrl(campaignId, assetId)"
      :interactive="isGameMaster"
      :pan-on-drag="!isGameMaster || editor.panOnDrag.value"
      :keyboard-pan="editor.selectedObject.value === null"
      :selected-id="editor.selectedId.value"
      :preview="editor.preview.value"
      @pointer="editor.onPointer"
      @image-error="imageError = true"
    />
    <p v-if="isGameMaster" id="map-editor-help" class="muted">{{ t('maps.editor.help') }}</p>

    <div v-if="isGameMaster" class="map-editor__panels">
      <StylePanel :style="editor.currentStyle.value" @change="editor.changeStyle" />
      <BackgroundPanel
        :campaign-id="campaignId"
        :map="map"
        :assets="assets"
        @imported="onImported"
        @change="editor.changeMap"
      />
    </div>

    <section class="map-editor__contents" aria-labelledby="contents-title">
      <h2 id="contents-title">{{ t('maps.editor.contents') }}</h2>
      <p class="muted">
        <template v-if="!map.backgroundAssetId">{{ t('maps.editor.noBackground') }}</template>
        <template v-else-if="backgroundCredit">
          {{ t('maps.editor.backgroundWithCredit', { credit: backgroundCredit }) }}
        </template>
        <template v-else>{{ t('maps.editor.hasBackground') }}</template>
      </p>
      <template v-for="group in objectsByLayer" :key="group.layer">
        <h3 :id="`layer-${group.layer}`">{{ t(`maps.layers.${group.layer}`) }}</h3>
        <ul v-if="group.objects.length > 0" :aria-labelledby="`layer-${group.layer}`">
          <li
            v-for="object in group.objects"
            :key="object.id"
            :aria-current="object.id === editor.selectedId.value ? 'true' : undefined"
          >
            {{ describe(object) }}
          </li>
        </ul>
        <p v-else class="muted">{{ t('maps.editor.emptyLayer') }}</p>
      </template>
    </section>
  </div>
</template>

<style scoped>
.map-editor {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.map-editor h2,
.map-editor h3 {
  margin: 0;
}
.map-editor__view-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.map-editor__canvas {
  height: min(70vh, 720px);
}
.map-editor__panels {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}
.map-editor__contents {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.map-editor__contents ul {
  margin: 0;
}
.map-editor__contents li[aria-current='true'] {
  font-weight: 600;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
