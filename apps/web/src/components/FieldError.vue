<script setup lang="ts">
defineProps<{ id: string; message: string }>();
</script>

<template>
  <p :id="id" class="field-error">
    <svg class="field-error__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <path d="M12 16h.01" />
    </svg>
    <span>{{ message }}</span>
  </p>
</template>

<style scoped>
.field-error {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  margin: 0;
  font-weight: 600;
  color: var(--p-message-error-color);
}
.field-error__icon {
  width: 18px;
  height: 18px;
  flex: none;
  margin-top: 3px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
}
</style>
