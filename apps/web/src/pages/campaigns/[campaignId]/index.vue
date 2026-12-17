<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import Textarea from 'primevue/textarea';
import {
  updateCampaignInputSchema,
  type CampaignMemberDto,
  type InvitationDto,
  type UserCampaignDto,
} from '@epiquest/shared';
import {
  closeInvitations,
  createInvitation,
  getCampaign,
  inviteLink,
  listMembers,
  updateCampaign,
} from '../../../api/campaigns.ts';
import { apiErrorMessage } from '../../../api/errors.ts';
import { campaignFieldErrors, type CampaignFieldErrors } from '../../../campaign-form.ts';
import FormField from '../../../components/FormField.vue';
import VisuallyHidden from '../../../components/VisuallyHidden.vue';
import CampaignMaps from '../../../maps/CampaignMaps.vue';

const { t, d } = useI18n();
const route = useRoute('/campaigns/[campaignId]/');

const heading = ref<HTMLElement | null>(null);
const current = ref<UserCampaignDto | null>(null);
const members = ref<CampaignMemberDto[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const editing = ref(false);
const form = ref({ name: '', description: '' });
const formErrors = ref<CampaignFieldErrors>({});
const saveError = ref<string | null>(null);
const saving = ref(false);

const invitation = ref<InvitationDto | null>(null);
const inviteError = ref<string | null>(null);
const invitePending = ref(false);
const status = ref('');

const isGameMaster = computed(() => current.value?.role === 'gm');
const link = computed(() => (invitation.value ? inviteLink(invitation.value.code) : ''));
const activeUntil = computed(() => {
  const expiresAt = current.value?.campaign.inviteExpiresAt;
  return expiresAt && new Date(expiresAt) > new Date() ? new Date(expiresAt) : null;
});
const fieldMessages = computed(() => ({
  name: formErrors.value.name && t(formErrors.value.name.key, formErrors.value.name.params),
  description:
    formErrors.value.description &&
    t(formErrors.value.description.key, formErrors.value.description.params),
}));

onMounted(() => {
  void load();
});

function translate(failure: unknown) {
  const { key, params } = apiErrorMessage(failure);
  return t(key, params);
}

async function load() {
  loading.value = true;
  loadError.value = null;
  try {
    const campaignId = route.params.campaignId;
    [current.value, members.value] = await Promise.all([
      getCampaign(campaignId),
      listMembers(campaignId),
    ]);
    document.title = t('app.pageTitle', { page: current.value.campaign.name });
  } catch (failure) {
    loadError.value = translate(failure);
  } finally {
    loading.value = false;
  }
  await nextTick();
  heading.value?.focus();
}

async function startEditing() {
  if (!current.value) return;
  form.value = {
    name: current.value.campaign.name,
    description: current.value.campaign.description ?? '',
  };
  formErrors.value = {};
  saveError.value = null;
  editing.value = true;
  await nextTick();
  document.getElementById('campaign-name')?.focus();
}

async function save() {
  if (!current.value) return;
  saveError.value = null;
  const input = updateCampaignInputSchema.safeParse({
    name: form.value.name,
    description: form.value.description.trim() === '' ? null : form.value.description,
  });
  if (!input.success) {
    formErrors.value = campaignFieldErrors(input.error.issues);
    await nextTick();
    document
      .getElementById(formErrors.value.name ? 'campaign-name' : 'campaign-description')
      ?.focus();
    return;
  }
  formErrors.value = {};
  saving.value = true;
  try {
    const campaign = await updateCampaign(current.value.campaign.id, input.data);
    current.value = { ...current.value, campaign };
    document.title = t('app.pageTitle', { page: campaign.name });
    editing.value = false;
    status.value = t('campaigns.detail.saved');
  } catch (failure) {
    saveError.value = translate(failure);
  } finally {
    saving.value = false;
  }
}

async function generateInvitation() {
  if (!current.value) return;
  inviteError.value = null;
  invitePending.value = true;
  try {
    invitation.value = await createInvitation(current.value.campaign.id);
    current.value = {
      ...current.value,
      campaign: { ...current.value.campaign, inviteExpiresAt: invitation.value.expiresAt },
    };
  } catch (failure) {
    inviteError.value = translate(failure);
  } finally {
    invitePending.value = false;
  }
}

async function stopInvitations() {
  if (!current.value) return;
  inviteError.value = null;
  invitePending.value = true;
  try {
    await closeInvitations(current.value.campaign.id);
    invitation.value = null;
    current.value = {
      ...current.value,
      campaign: { ...current.value.campaign, inviteExpiresAt: null },
    };
    status.value = t('campaigns.invite.closed');
  } catch (failure) {
    inviteError.value = translate(failure);
  } finally {
    invitePending.value = false;
  }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    status.value = t('campaigns.invite.copied');
  } catch (failure) {
    inviteError.value = translate(failure);
  }
}
</script>

<template>
  <main class="campaign">
    <RouterLink to="/">{{ t('campaigns.detail.back') }}</RouterLink>
    <VisuallyHidden role="status">{{ status }}</VisuallyHidden>
    <p v-if="loading" role="status">{{ t('campaigns.detail.loading') }}</p>
    <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
    <template v-else-if="current">
      <header class="campaign__header">
        <h1 ref="heading" tabindex="-1">{{ current.campaign.name }}</h1>
        <Tag :value="t(`campaigns.roles.${current.role}`)" />
      </header>

      <form v-if="editing" class="campaign__form" novalidate @submit.prevent="save">
        <h2>{{ t('campaigns.detail.editTitle') }}</h2>
        <Message v-if="saveError" severity="error">{{ saveError }}</Message>
        <FormField
          id="campaign-name"
          :label="t('campaigns.fields.name')"
          :error="fieldMessages.name"
        >
          <template #default="{ id, describedBy, invalid }">
            <InputText
              :id="id"
              v-model="form.name"
              autocomplete="off"
              :invalid="invalid"
              :aria-describedby="describedBy"
            />
          </template>
        </FormField>
        <FormField
          id="campaign-description"
          :label="t('campaigns.fields.description')"
          :hint="t('campaigns.fields.descriptionHint')"
          :error="fieldMessages.description"
        >
          <template #default="{ id, describedBy, invalid }">
            <Textarea
              :id="id"
              v-model="form.description"
              rows="4"
              auto-resize
              :invalid="invalid"
              :aria-describedby="describedBy"
            />
          </template>
        </FormField>
        <div class="campaign__actions">
          <Button
            type="submit"
            :loading="saving"
            :label="saving ? t('campaigns.detail.saving') : t('campaigns.detail.save')"
          />
          <Button
            severity="secondary"
            variant="text"
            :label="t('campaigns.detail.cancel')"
            @click="editing = false"
          />
        </div>
      </form>
      <template v-else>
        <p class="muted">
          {{ current.campaign.description ?? t('campaigns.detail.noDescription') }}
        </p>
        <Button
          v-if="isGameMaster"
          severity="secondary"
          variant="outlined"
          :label="t('campaigns.detail.edit')"
          @click="startEditing"
        />
      </template>

      <section class="campaign__section" aria-labelledby="members-title">
        <h2 id="members-title">{{ t('campaigns.detail.members') }}</h2>
        <ul class="member-list">
          <li v-for="member in members" :key="member.userId">
            <span class="member-list__name">{{ member.displayName }}</span>
            <Tag :value="t(`campaigns.roles.${member.role}`)" severity="secondary" />
            <span class="muted">
              {{ t('campaigns.detail.joinedOn', { date: d(new Date(member.joinedAt), 'short') }) }}
            </span>
          </li>
        </ul>
      </section>

      <CampaignMaps :campaign-id="current.campaign.id" :is-game-master="isGameMaster" />

      <section v-if="isGameMaster" class="campaign__section" aria-labelledby="invite-title">
        <h2 id="invite-title">{{ t('campaigns.invite.title') }}</h2>
        <p class="muted">{{ t('campaigns.invite.intro') }}</p>
        <Message v-if="inviteError" severity="error">{{ inviteError }}</Message>

        <dl v-if="invitation" class="invite">
          <dt>{{ t('campaigns.invite.code') }}</dt>
          <dd>
            <code class="invite__code">{{ invitation.code }}</code>
            <Button
              size="small"
              severity="secondary"
              variant="outlined"
              :label="t('campaigns.invite.copyCode')"
              @click="copy(invitation.code)"
            />
          </dd>
          <dt>{{ t('campaigns.invite.link') }}</dt>
          <dd>
            <code class="invite__link">{{ link }}</code>
            <Button
              size="small"
              severity="secondary"
              variant="outlined"
              :label="t('campaigns.invite.copyLink')"
              @click="copy(link)"
            />
          </dd>
          <dd class="muted">
            {{ t('campaigns.invite.expires', { date: d(new Date(invitation.expiresAt), 'long') }) }}
          </dd>
        </dl>
        <p v-else-if="activeUntil" class="muted">
          {{ t('campaigns.invite.active', { date: d(activeUntil, 'long') }) }}
        </p>
        <p v-else class="muted">{{ t('campaigns.invite.none') }}</p>

        <div class="campaign__actions">
          <Button
            :loading="invitePending"
            :label="
              invitation || activeUntil
                ? t('campaigns.invite.regenerate')
                : t('campaigns.invite.generate')
            "
            :aria-describedby="invitation || activeUntil ? 'regenerate-hint' : undefined"
            @click="generateInvitation"
          />
          <Button
            v-if="invitation || activeUntil"
            severity="secondary"
            variant="outlined"
            :disabled="invitePending"
            :label="t('campaigns.invite.close')"
            @click="stopInvitations"
          />
        </div>
        <p v-if="invitation || activeUntil" id="regenerate-hint" class="muted">
          {{ t('campaigns.invite.regenerateHint') }}
        </p>
      </section>
    </template>
  </main>
</template>

<style scoped>
.campaign {
  flex-grow: 1;
  box-sizing: border-box;
  max-width: 720px;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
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
.campaign__form,
.campaign__section {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.campaign__form :deep(textarea) {
  width: 100%;
}
.campaign__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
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
.member-list__name {
  font-weight: 600;
}
.invite {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.invite dt {
  font-weight: 600;
}
.invite dd {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.invite__code {
  font-size: 1.5rem;
  letter-spacing: 0.1em;
}
.invite__link {
  overflow-wrap: anywhere;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
