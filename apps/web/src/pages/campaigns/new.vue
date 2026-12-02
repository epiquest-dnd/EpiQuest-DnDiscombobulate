<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import FormField from '../../components/FormField.vue';

const { t } = useI18n();

const heading = ref<HTMLElement | null>(null);
const name = ref('');
const description = ref('');
const errors = ref<Partial<Record<'name' | 'description', string>>>({});
const serverError = ref<string | null>(null);
const pending = ref(false);

onMounted(() => {
  document.title = t('campaigns.new.pageTitle');
  heading.value?.focus();
});

async function submit() {
  pending.value = false;
}
</script>

<template>
  <main class="campaign-new">
    <h1 ref="heading" tabindex="-1">{{ t('campaigns.new.title') }}</h1>
    <Message v-if="serverError" severity="error">{{ serverError }}</Message>
    <form novalidate @submit.prevent="submit">
      <FormField id="name" :label="t('campaigns.fields.name')" :error="errors.name">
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
        :error="errors.description"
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
  min-height: 100vh;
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
