<script setup lang="ts">
withDefaults(defineProps<{ tilt?: number }>(), { tilt: -6 });
</script>

<template>
  <svg class="art" viewBox="0 0 460 520" aria-hidden="true" focusable="false">
    <polygon class="art__ghost" points="230,10 440,130 440,390 230,510 20,390 20,130" />
    <polygon class="art__ghost" points="230,60 395,155 395,365 230,460 65,365 65,155" />
    <polygon class="art__hex" points="230,110 352,180 352,340 230,410 108,340 108,180" />
    <polygon
      class="art__die"
      points="160,230 300,190 262,330"
      :transform="`rotate(${tilt} 230 260)`"
    />
    <circle class="art__gold" cx="236" cy="254" r="14" />
    <circle class="art__light" cx="96" cy="96" r="7" />
    <circle class="art__light" cx="392" cy="84" r="5" />
    <circle class="art__gold" cx="352" cy="452" r="8" />
  </svg>
</template>

<style scoped>
.art {
  width: 100%;
  max-width: 460px;
  height: auto;
}
.art__ghost {
  fill: none;
  stroke: var(--p-surface-50);
  stroke-opacity: 0.08;
  stroke-width: 2;
}
.art__hex {
  fill: none;
  stroke: var(--p-primary-color);
  stroke-width: 10;
  stroke-linejoin: round;
}
.art__die {
  fill: none;
  stroke: var(--p-surface-50);
  stroke-width: 8;
  stroke-linejoin: round;
}
.art__gold {
  fill: var(--p-primary-color);
}
.art__light {
  fill: var(--p-surface-50);
}
</style>
