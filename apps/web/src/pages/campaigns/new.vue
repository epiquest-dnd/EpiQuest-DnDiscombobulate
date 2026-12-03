<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { createCampaignInputSchema } from '@epiquest/shared';
import { createCampaign } from '../../api/campaigns.ts';
import { apiErrorMessage } from '../../api/errors.ts';
import { campaignFieldErrors, type CampaignFieldErrors } from '../../campaign-form.ts';
import FormField from '../../components/FormField.vue';

const { t } = useI18n();
const router = useRouter();

const heading = ref<HTMLElement | null>(null);
const name = ref('');
const description = ref('');
const errors = ref<CampaignFieldErrors>({});
const serverError = ref<string | null>(null);
const pending = ref(false);

const messages = computed(() => ({
  name: errors.value.name && t(errors.value.name.key, errors.value.name.params),
  description:
    errors.value.description && t(errors.value.description.key, errors.value.description.params),
}));

onMounted(() => {
  document.title = t('app.pageTitle', { page: t('campaigns.new.pageTitle') });
  heading.value?.focus();
});

async function submit() {
  serverError.value = null;
  const input = createCampaignInputSchema.safeParse({
    name: name.value,
    description: description.value.trim() === '' ? null : description.value,
  });
  if (!input.success) {
    errors.value = campaignFieldErrors(input.error.issues);
    await nextTick();
    document.getElementById(errors.value.name ? 'name' : 'description')?.focus();
    return;
  }
  errors.value = {};
  pending.value = true;
  try {
    const campaign = await createCampaign(input.data);
    await router.push(`/campaigns/${campaign.id}`);
  } catch (failure) {
    const { key, params } = apiErrorMessage(failure);
    serverError.value = t(key, params);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <main class="campaign-new">
    <h1 ref="heading" tabindex="-1">{{ t('campaigns.new.title') }}</h1>
    <Message v-if="serverError" severity="error">{{ serverError }}</Message>
    <form novalidate @submit.prevent="submit">
      <FormField id="name" :label="t('campaigns.fields.name')" :error="messages.name">
        <template #default="{ id, describedBy, invalid }">
          <InputText
            :id="id"
            v-model="name"
            autocomplete="off"
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </template>
      </FormField>

      <FormField
        id="description"
        :label="t('campaigns.fields.description')"
        :hint="t('campaigns.fields.descriptionHint')"
        :error="messages.description"
      >
        <template #default="{ id, describedBy, invalid }">
          <Textarea
            :id="id"
            v-model="description"
            rows="4"
            auto-resize
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </template>
      </FormField>

      <div class="campaign-new__actions">
        <Button
          type="submit"
          :loading="pending"
          :label="pending ? t('campaigns.new.submitting') : t('campaigns.new.submit')"
        />
        <RouterLink to="/">{{ t('campaigns.new.cancel') }}</RouterLink>
      </div>
    </form>
  </main>
</template>

<style scoped>
.campaign-new {
  flex-grow: 1;
  box-sizing: border-box;
  max-width: 560px;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  gap: 28px;
}
.campaign-new h1 {
  margin: 0;
}
.campaign-new form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.campaign-new :deep(textarea) {
  width: 100%;
}
.campaign-new__actions {
  display: flex;
  align-items: center;
  gap: 24px;
}
</style>
