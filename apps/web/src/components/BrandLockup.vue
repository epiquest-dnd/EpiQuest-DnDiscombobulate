<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BrandMark from './BrandMark.vue';

withDefaults(defineProps<{ size?: 'sm' | 'lg'; showKind?: boolean }>(), {
  size: 'sm',
  showKind: false,
});

const { t } = useI18n();
</script>

<template>
  <div class="brand" :class="`brand--${size}`">
    <BrandMark :size="size === 'lg' ? 96 : 40" />
    <div class="brand__text">
      <span class="brand__name">{{ t('app.brand') }}</span>
      <span v-if="showKind" class="brand__kind">{{ t('app.kind') }}</span>
    </div>
  </div>
</template>

<style scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}
.brand--lg {
  flex-direction: column;
  align-items: flex-start;
  gap: 28px;
}
.brand__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.brand__name {
  font-family: 'Lora Variable', serif;
  font-weight: 700;
  font-size: 1.375rem;
  line-height: 1.1;
  color: var(--p-text-color);
}
.brand--lg .brand__name {
  font-size: clamp(2.25rem, 5vw, 3.25rem);
}
.brand__kind {
  font-size: 0.875rem;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--p-primary-color);
}
</style>
