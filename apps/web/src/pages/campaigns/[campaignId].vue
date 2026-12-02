<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import type { CampaignMemberDto, InvitationDto, UserCampaignDto } from '@epiquest/shared';

const { t, d } = useI18n();
const route = useRoute('/campaigns/[campaignId]');

const heading = ref<HTMLElement | null>(null);
const current = ref<UserCampaignDto | null>(null);
const members = ref<CampaignMemberDto[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const invitation = ref<InvitationDto | null>(null);
const inviteError = ref<string | null>(null);
const invitePending = ref(false);
const inviteStatus = ref<string | null>(null);

const isGameMaster = computed(() => current.value?.role === 'gm');
const campaignId = computed(() => route.params.campaignId);

onMounted(() => {
  void load();
});

async function load() {
  loading.value = false;
}

async function generateInvitation() {
  invitePending.value = false;
}

async function stopInvitations() {
  invitePending.value = false;
}

async function copy(text: string) {
  inviteStatus.value = text ? t('campaigns.invite.copied') : null;
}
</script>

<template>
  <main class="campaign">
    <RouterLink to="/">{{ t('campaigns.detail.back') }}</RouterLink>
    <p v-if="loading" role="status">{{ t('campaigns.detail.loading') }}</p>
    <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
    <template v-else-if="current">
      <header class="campaign__header">
        <h1 ref="heading" tabindex="-1">{{ current.campaign.name }}</h1>
        <Tag :value="t(`campaigns.roles.${current.role}`)" />
      </header>
      <p class="muted">
        {{ current.campaign.description ?? t('campaigns.detail.noDescription') }}
      </p>

      <section class="campaign__section" aria-labelledby="members-title">
        <h2 id="members-title">{{ t('campaigns.detail.members') }}</h2>
        <ul class="member-list">
          <li v-for="member in members" :key="member.userId">
            <span>{{ member.displayName }}</span>
            <Tag :value="t(`campaigns.roles.${member.role}`)" severity="secondary" />
            <span class="muted">
              {{ t('campaigns.detail.joinedOn', { date: d(new Date(member.joinedAt), 'short') }) }}
            </span>
          </li>
        </ul>
      </section>

      <section v-if="isGameMaster" class="campaign__section" aria-labelledby="invite-title">
        <h2 id="invite-title">{{ t('campaigns.invite.title') }}</h2>
        <p class="muted">{{ t('campaigns.invite.intro') }}</p>
        <Message v-if="inviteError" severity="error">{{ inviteError }}</Message>
        <p class="visually-hidden" role="status">{{ inviteStatus }}</p>
        <Button
          :loading="invitePending"
          :label="invitation ? t('campaigns.invite.regenerate') : t('campaigns.invite.generate')"
          @click="generateInvitation"
        />
        <Button
          severity="secondary"
          variant="outlined"
          :disabled="invitePending"
          :label="t('campaigns.invite.close')"
          @click="stopInvitations"
        />
        <p class="muted">{{ campaignId }}</p>
        <Button :label="t('campaigns.invite.copyCode')" @click="copy(invitation?.code ?? '')" />
      </section>
    </template>
  </main>
</template>

<style scoped>
.campaign {
  min-height: 100vh;
  box-sizing: border-box;
  max-width: 720px;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.campaign h1,
.campaign h2 {
  margin: 0;
}
.campaign__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
.campaign__section {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}
.member-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.member-list li {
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
