<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import Message from 'primevue/message';
import { joinCampaign } from '../../api/campaigns.ts';
import { apiErrorMessage } from '../../api/errors.ts';

const { t } = useI18n();
const route = useRoute('/join/[code]');
const router = useRouter();

const heading = ref<HTMLElement | null>(null);
const error = ref<string | null>(null);

onMounted(() => {
  document.title = t('app.pageTitle', { page: t('campaigns.join.pageTitle') });
  heading.value?.focus();
  void join();
});

async function join() {
  try {
    const campaign = await joinCampaign(route.params.code);
    await router.replace(`/campaigns/${campaign.id}`);
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    error.value = t(key, params);
  }
}
</script>

<template>
  <main class="join">
    <h1 ref="heading" tabindex="-1">{{ t('campaigns.join.pageTitle') }}</h1>
    <template v-if="error">
      <Message severity="error">{{ error }}</Message>
      <RouterLink to="/">{{ t('campaigns.join.back') }}</RouterLink>
    </template>
    <p v-else role="status">{{ t('campaigns.join.joining') }}</p>
  </main>
</template>

<style scoped>
.join {
  flex-grow: 1;
  box-sizing: border-box;
  max-width: 560px;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.join h1 {
  margin: 0;
}
</style>
