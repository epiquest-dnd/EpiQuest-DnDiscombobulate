<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import type { MapDetailDto, ObjectLayerKindDto, UserCampaignDto } from '@epiquest/shared';
import { assetUrl } from '../../../../api/assets.ts';
import { getCampaign } from '../../../../api/campaigns.ts';
import { apiErrorMessage } from '../../../../api/errors.ts';
import { getMap } from '../../../../api/maps.ts';
import { describeObject } from '../../../../maps/describe.ts';
import type { Grid } from '../../../../maps/grid.ts';
import MapCanvas from '../../../../maps/MapCanvas.vue';

const { t } = useI18n();
const route = useRoute('/campaigns/[campaignId]/maps/[mapId]');

const heading = ref<HTMLElement | null>(null);
const canvas = ref<InstanceType<typeof MapCanvas> | null>(null);
const campaign = ref<UserCampaignDto | null>(null);
const detail = ref<MapDetailDto | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);
const imageError = ref(false);

const OBJECT_LAYERS: ObjectLayerKindDto[] = ['background', 'decor', 'gm'];

const campaignId = computed(() => route.params.campaignId);
const isGameMaster = computed(() => campaign.value?.role === 'gm');
const grid = computed<Grid | null>(() =>
  detail.value
    ? {
        type: detail.value.map.gridType,
        cellPx: detail.value.map.cellPx,
        widthCells: detail.value.map.widthCells,
        heightCells: detail.value.map.heightCells,
      }
    : null,
);
const objectsByLayer = computed(() =>
  OBJECT_LAYERS.map((layer) => ({
    layer,
    objects: detail.value?.objects.filter((object) => object.layer === layer) ?? [],
  })),
);

function describe(object: MapDetailDto['objects'][number]) {
  const { key, params } = describeObject(object);
  const text = t(key, params);
  return object.label ? `${object.label} — ${text}` : text;
}

onMounted(async () => {
  try {
    [campaign.value, detail.value] = await Promise.all([
      getCampaign(campaignId.value),
      getMap(campaignId.value, route.params.mapId),
    ]);
    document.title = t('app.pageTitle', { page: detail.value.map.name });
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    loadError.value = t(key, params);
  } finally {
    loading.value = false;
  }
  await nextTick();
  heading.value?.focus();
});
</script>

<template>
  <main class="editor">
    <RouterLink :to="`/campaigns/${campaignId}`">{{ t('maps.editor.back') }}</RouterLink>
    <p v-if="loading" role="status">{{ t('maps.editor.loading') }}</p>
    <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
    <template v-else-if="detail && grid">
      <header class="editor__header">
        <h1 ref="heading" tabindex="-1">{{ detail.map.name }}</h1>
        <span class="muted">
          {{
            t(`maps.gridSize.${detail.map.gridType}`, {
              width: detail.map.widthCells,
              height: detail.map.heightCells,
            })
          }}
        </span>
        <Tag v-if="detail.map.active" :value="t('maps.active')" severity="success" />
      </header>
      <Message v-if="!isGameMaster" severity="info">{{ t('maps.editor.gameMasterOnly') }}</Message>
      <Message v-if="imageError" severity="warn">{{ t('maps.editor.imageError') }}</Message>

      <div class="editor__view-controls" role="toolbar" :aria-label="t('maps.canvas.viewControls')">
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
        class="editor__canvas"
        :grid="grid"
        :background-asset-id="detail.map.backgroundAssetId"
        :background-offset="detail.map.backgroundOffset"
        :objects="detail.objects"
        :asset-url="(assetId) => assetUrl(campaignId, assetId)"
        @image-error="imageError = true"
      />

      <section class="editor__contents" aria-labelledby="contents-title">
        <h2 id="contents-title">{{ t('maps.editor.contents') }}</h2>
        <p class="muted">
          {{
            detail.map.backgroundAssetId
              ? t('maps.editor.hasBackground')
              : t('maps.editor.noBackground')
          }}
        </p>
        <template v-for="group in objectsByLayer" :key="group.layer">
          <h3 :id="`layer-${group.layer}`">{{ t(`maps.layers.${group.layer}`) }}</h3>
          <ul v-if="group.objects.length > 0" :aria-labelledby="`layer-${group.layer}`">
            <li v-for="object in group.objects" :key="object.id">{{ describe(object) }}</li>
          </ul>
          <p v-else class="muted">{{ t('maps.editor.emptyLayer') }}</p>
        </template>
      </section>
    </template>
  </main>
</template>

<style scoped>
.editor {
  flex-grow: 1;
  box-sizing: border-box;
  padding: 24px clamp(16px, 4vw, 48px);
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.editor h1,
.editor h2,
.editor h3 {
  margin: 0;
}
.editor__header,
.editor__view-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.editor__canvas {
  height: min(70vh, 720px);
}
.editor__contents {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.editor__contents ul {
  margin: 0;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
