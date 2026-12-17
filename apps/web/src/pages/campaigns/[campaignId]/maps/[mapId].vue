<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import type { MapDetailDto, UserCampaignDto } from '@epiquest/shared';
import { getCampaign } from '../../../../api/campaigns.ts';
import { apiErrorMessage } from '../../../../api/errors.ts';
import { getMap } from '../../../../api/maps.ts';
import MapEditor from '../../../../maps/MapEditor.vue';

const { t } = useI18n();
const route = useRoute('/campaigns/[campaignId]/maps/[mapId]');

const heading = ref<HTMLElement | null>(null);
const campaign = ref<UserCampaignDto | null>(null);
const detail = ref<MapDetailDto | null>(null);
const loading = ref(true);
const loadError = ref<string | null>(null);

const campaignId = computed(() => route.params.campaignId);
const isGameMaster = computed(() => campaign.value?.role === 'gm');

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
    <template v-else-if="detail">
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
      <MapEditor :campaign-id="campaignId" :detail="detail" :is-game-master="isGameMaster" />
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
.editor h1 {
  margin: 0;
}
.editor__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
