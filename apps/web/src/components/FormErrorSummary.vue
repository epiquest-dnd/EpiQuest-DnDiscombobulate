<script lang="ts">
export type FormErrorItem = { fieldId: string; message: string };
</script>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

defineProps<{ errors: FormErrorItem[] }>();

const { t } = useI18n();
const root = ref<HTMLElement | null>(null);

function focusField(fieldId: string) {
  document.getElementById(fieldId)?.focus();
}

defineExpose({ focus: () => root.value?.focus() });
</script>

<template>
  <div v-if="errors.length > 0" ref="root" class="error-summary" role="alert" tabindex="-1">
    <svg class="error-summary__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 3l9 16H3z" />
      <path d="M12 10v4" />
      <path d="M12 17h.01" />
    </svg>
    <div class="error-summary__body">
      <h2 class="error-summary__title">{{ t('form.errorSummary', errors.length) }}</h2>
      <ul class="error-summary__list">
        <li v-for="error in errors" :key="error.fieldId">
          <a :href="`#${error.fieldId}`" @click.prevent="focusField(error.fieldId)">
            {{ error.message }}
          </a>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.error-summary {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border: 2px solid var(--p-message-error-border-color);
  border-radius: var(--p-content-border-radius);
  background: var(--p-message-error-background);
}
.error-summary:focus-visible {
  outline: var(--p-focus-ring-width) var(--p-focus-ring-style) var(--p-focus-ring-color);
  outline-offset: var(--p-focus-ring-offset);
}
.error-summary__icon {
  width: 22px;
  height: 22px;
  flex: none;
  margin-top: 1px;
  fill: none;
  stroke: var(--p-message-error-color);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.error-summary__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.error-summary__title {
  margin: 0;
  font-family: inherit;
  font-size: 1rem;
  font-weight: 700;
}
.error-summary__list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.error-summary__list a {
  display: inline-block;
  min-height: 24px;
  line-height: 24px;
  color: var(--p-message-error-color);
}
</style>
