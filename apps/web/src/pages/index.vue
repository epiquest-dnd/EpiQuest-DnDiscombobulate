<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import {
  joinCampaignInputSchema,
  referenceCharacters,
  type UserCampaignDto,
} from '@epiquest/shared';
import { joinCampaign, listCampaigns } from '../api/campaigns.ts';
import { apiErrorMessage } from '../api/errors.ts';
import BrandLockup from '../components/BrandLockup.vue';
import FormField from '../components/FormField.vue';
import HexBackdrop from '../components/HexBackdrop.vue';
import { currentUser, logout } from '../session.ts';

const { t } = useI18n();
const router = useRouter();

const heading = ref<HTMLElement | null>(null);
const pending = ref(false);
const error = ref<string | null>(null);

const campaigns = ref<UserCampaignDto[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const code = ref('');
const codeError = ref<string | null>(null);
const joinError = ref<string | null>(null);
const joining = ref(false);

onMounted(() => {
  document.title = t('app.pageTitle', { page: t('home.pageTitle') });
  heading.value?.focus();
  void loadCampaigns();
});

async function loadCampaigns() {
  loading.value = true;
  loadError.value = null;
  try {
    campaigns.value = await listCampaigns();
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    loadError.value = t(key, params);
  } finally {
    loading.value = false;
  }
}

async function join() {
  joinError.value = null;
  const input = joinCampaignInputSchema.safeParse({ code: code.value });
  if (!input.success) {
    codeError.value = t('campaigns.validation.codeRequired');
    await nextTick();
    document.getElementById('invite-code')?.focus();
    return;
  }
  codeError.value = null;
  joining.value = true;
  try {
    const campaign = await joinCampaign(input.data.code);
    await router.push(`/campaigns/${campaign.id}`);
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    joinError.value = t(key, params);
  } finally {
    joining.value = false;
  }
}

async function signOut() {
  error.value = null;
  pending.value = true;
  try {
    await logout();
  } catch {
    error.value = t('server.unreachable');
    return;
  } finally {
    pending.value = false;
  }
  await router.replace('/login');
}
</script>

<template>
  <main class="home">
    <HexBackdrop fade="corner" />
    <header class="home__header">
      <BrandLockup />
      <Button
        severity="secondary"
        variant="outlined"
        :loading="pending"
        :label="t('home.signOut')"
        @click="signOut"
      />
    </header>
    <div class="home__content">
      <h1 ref="heading" tabindex="-1">
        {{ t('home.greeting', { name: currentUser?.displayName ?? '' }) }}
      </h1>
      <Message v-if="error" severity="error">{{ error }}</Message>

      <section class="home__section" aria-labelledby="campaigns-title">
        <div class="home__section-header">
          <h2 id="campaigns-title">{{ t('campaigns.list.title') }}</h2>
          <RouterLink to="/campaigns/new" class="p-button">
            {{ t('campaigns.list.create') }}
          </RouterLink>
        </div>
        <p v-if="loading" role="status">{{ t('campaigns.list.loading') }}</p>
        <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
        <p v-else-if="campaigns.length === 0" class="muted">{{ t('campaigns.list.empty') }}</p>
        <ul v-else class="campaign-list">
          <li v-for="{ campaign, role } in campaigns" :key="campaign.id">
            <RouterLink :to="`/campaigns/${campaign.id}`">{{ campaign.name }}</RouterLink>
            <Tag :value="t(`campaigns.roles.${role}`)" />
          </li>
        </ul>
      </section>

      <section class="home__section" aria-labelledby="join-title">
        <h2 id="join-title">{{ t('campaigns.join.title') }}</h2>
        <Message v-if="joinError" severity="error">{{ joinError }}</Message>
        <form class="join-form" novalidate @submit.prevent="join">
          <FormField
            id="invite-code"
            :label="t('campaigns.fields.code')"
            :hint="t('campaigns.fields.codeHint')"
            :error="codeError ?? undefined"
          >
            <template #default="{ id, describedBy, invalid }">
              <InputText
                :id="id"
                v-model="code"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                :invalid="invalid"
                :aria-describedby="describedBy"
              />
            </template>
          </FormField>
          <Button
            type="submit"
            :loading="joining"
            :label="joining ? t('campaigns.join.submitting') : t('campaigns.join.submit')"
          />
        </form>
      </section>

      <section class="home__section" aria-labelledby="examples-title">
        <h2 id="examples-title">{{ t('character.examples.title') }}</h2>
        <p class="muted">{{ t('character.examples.intro') }}</p>
        <ul class="campaign-list">
          <li v-for="(_, id) in referenceCharacters" :key="id">
            <RouterLink :to="`/characters/examples/${id}`">
              {{ t(`character.examples.names.${id}`) }}
            </RouterLink>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped>
.home {
  flex-grow: 1;
  box-sizing: border-box;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  gap: 64px;
}
.home__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.home__content {
  max-width: 640px;
  display: flex;
  flex-direction: column;
  gap: 40px;
}
.home__content h1,
.home__content h2 {
  margin: 0;
}
.home__section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.home__section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.campaign-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.campaign-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  border: 1px solid var(--p-content-border-color);
  border-radius: 8px;
}
.join-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 320px;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
