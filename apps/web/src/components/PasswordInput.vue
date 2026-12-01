<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import InputText from 'primevue/inputtext';
import VisuallyHidden from './VisuallyHidden.vue';

defineProps<{
  id: string;
  autocomplete: 'current-password' | 'new-password';
  invalid?: boolean;
  describedBy?: string;
}>();

const model = defineModel<string>({ required: true });
const visible = ref(false);
const { t } = useI18n();
</script>

<template>
  <div class="password">
    <InputText
      :id="id"
      v-model="model"
      class="password__input"
      :type="visible ? 'text' : 'password'"
      :autocomplete="autocomplete"
      autocapitalize="off"
      spellcheck="false"
      :invalid="invalid"
      :aria-describedby="describedBy"
    />
    <button
      type="button"
      class="password__toggle"
      :aria-pressed="visible"
      :aria-controls="id"
      @click="visible = !visible"
    >
      <svg class="password__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        <path v-if="visible" d="M4 4l16 16" />
      </svg>
      <VisuallyHidden>{{ t('form.showPassword') }}</VisuallyHidden>
    </button>
  </div>
</template>

<style scoped>
.password {
  position: relative;
}
.password__input {
  width: 100%;
  padding-right: 52px;
}
.password__toggle {
  position: absolute;
  top: 0;
  right: 0;
  width: 48px;
  height: 100%;
  min-height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--p-form-field-border-radius);
  background: transparent;
  color: var(--p-text-muted-color);
  cursor: pointer;
}
.password__toggle:hover {
  color: var(--p-text-color);
}
.password__toggle:focus-visible {
  outline: var(--p-focus-ring-width) var(--p-focus-ring-style) var(--p-focus-ring-color);
  outline-offset: calc(-1 * var(--p-focus-ring-width));
}
.password__icon {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
