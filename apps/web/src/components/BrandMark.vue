<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 40 });
</script>

<template>
  <svg
    class="mark"
    :width="size"
    :height="size"
    viewBox="0 0 64 64"
    aria-hidden="true"
    focusable="false"
  >
    <rect class="mark__bg" width="64" height="64" rx="14" />
    <polygon class="mark__hex" points="32,9 52,20.5 52,43.5 32,55 12,43.5 12,20.5" />
    <polygon class="mark__die" points="20,28 43,21 37,44" />
    <circle class="mark__gold" cx="34" cy="31" r="3" />
    <circle class="mark__light" cx="14" cy="13" r="1.8" />
    <circle class="mark__light" cx="54" cy="12" r="1.5" />
    <circle class="mark__gold" cx="47" cy="52" r="1.8" />
  </svg>
</template>

<style scoped>
.mark {
  flex: none;
}
.mark__bg {
  fill: var(--p-surface-950);
}
.mark__hex {
  fill: none;
  stroke: var(--p-primary-color);
  stroke-width: 3.5;
  stroke-linejoin: round;
}
.mark__die {
  fill: none;
  stroke: var(--p-surface-50);
  stroke-width: 3;
  stroke-linejoin: round;
}
.mark__gold {
  fill: var(--p-primary-color);
}
.mark__light {
  fill: var(--p-surface-50);
}
</style>
