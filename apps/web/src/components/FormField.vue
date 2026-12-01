<script setup lang="ts">
import { computed } from 'vue';
import FieldError from './FieldError.vue';

const props = defineProps<{ id: string; label: string; hint?: string; error?: string }>();

defineSlots<{
  default(props: { id: string; describedBy: string | undefined; invalid: boolean }): unknown;
}>();

const hintId = computed(() => `${props.id}-hint`);
const errorId = computed(() => `${props.id}-error`);
const describedBy = computed(() => {
  const ids = [props.hint ? hintId.value : null, props.error ? errorId.value : null].filter(
    (id) => id !== null,
  );
  return ids.length > 0 ? ids.join(' ') : undefined;
});
</script>

<template>
  <div class="form-field">
    <label :for="id" class="form-field__label">{{ label }}</label>
    <p v-if="hint" :id="hintId" class="form-field__hint">{{ hint }}</p>
    <slot v-bind="{ id, describedBy, invalid: !!error }" />
    <FieldError v-if="error" :id="errorId" :message="error" />
  </div>
</template>

<style scoped>
.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.form-field__label {
  font-weight: 600;
}
.form-field__hint {
  margin: 0;
  color: var(--p-text-muted-color);
}
.form-field :deep(input) {
  width: 100%;
}
</style>
