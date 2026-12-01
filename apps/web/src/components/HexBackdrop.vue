<script setup lang="ts">
import { useId } from 'vue';

withDefaults(defineProps<{ fade?: 'left' | 'right' | 'corner' | 'none' }>(), { fade: 'left' });

const patternId = `hex-grid-${useId()}`;

const W = 48.5;
const R = 28;

function hex(cx: number, cy: number) {
  const h = W / 2;
  return `M${cx},${cy - R} L${cx + h},${cy - R / 2} L${cx + h},${cy + R / 2} L${cx},${cy + R} L${cx - h},${cy + R / 2} L${cx - h},${cy - R / 2} Z`;
}

const cells = [hex(W / 2, R), hex(0, 2.5 * R), hex(W, 2.5 * R), hex(0, -R / 2), hex(W, -R / 2)];

const sparks = [
  { x: 8, y: 14, size: 6, gold: false },
  { x: 22, y: 82, size: 8, gold: true },
  { x: 47, y: 9, size: 5, gold: false },
  { x: 63, y: 91, size: 6, gold: false },
  { x: 88, y: 18, size: 9, gold: true },
  { x: 94, y: 64, size: 5, gold: false },
];

const accents = [
  { x: 78, y: 8, size: 64 },
  { x: 4, y: 58, size: 44 },
];
</script>

<template>
  <div class="backdrop" :class="`backdrop--fade-${fade}`" aria-hidden="true">
    <svg class="backdrop__grid" width="100%" height="100%" focusable="false">
      <defs>
        <pattern :id="patternId" :width="W" :height="3 * R" patternUnits="userSpaceOnUse">
          <path v-for="(d, index) in cells" :key="index" class="backdrop__cell" :d="d" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" :fill="`url(#${patternId})`" />
    </svg>
    <svg
      v-for="(accent, index) in accents"
      :key="`accent-${index}`"
      class="backdrop__accent"
      viewBox="0 0 64 64"
      focusable="false"
      :style="{ left: `${accent.x}%`, top: `${accent.y}%`, width: `${accent.size}px` }"
    >
      <polygon points="32,4 56,18 56,46 32,60 8,46 8,18" />
    </svg>
    <span
      v-for="(spark, index) in sparks"
      :key="`spark-${index}`"
      class="backdrop__spark"
      :class="{ 'backdrop__spark--gold': spark.gold }"
      :style="{ left: `${spark.x}%`, top: `${spark.y}%`, width: `${spark.size}px` }"
    />
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.backdrop__grid {
  position: absolute;
  inset: 0;
}
.backdrop--fade-left .backdrop__grid {
  mask-image: linear-gradient(to right, transparent 10%, #000 70%);
}
.backdrop--fade-right .backdrop__grid {
  mask-image: linear-gradient(to left, transparent 10%, #000 70%);
}
.backdrop--fade-corner .backdrop__grid {
  mask-image: radial-gradient(circle at 0% 100%, #000 0%, transparent 60%);
}
.backdrop__cell {
  fill: none;
  stroke: var(--p-surface-50);
  stroke-opacity: 0.05;
  stroke-width: 1.5;
}
.backdrop__accent {
  position: absolute;
  height: auto;
  fill: none;
  stroke: var(--p-primary-color);
  stroke-opacity: 0.35;
  stroke-width: 2.5;
  stroke-linejoin: round;
}
.backdrop__spark {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--p-surface-50);
  opacity: 0.5;
}
.backdrop__spark--gold {
  background: var(--p-primary-color);
  opacity: 0.9;
}
@media (max-width: 900px) {
  .backdrop__grid {
    mask-image: linear-gradient(to bottom, transparent 30%, #000 100%);
  }
  .backdrop__accent {
    display: none;
  }
}
</style>
