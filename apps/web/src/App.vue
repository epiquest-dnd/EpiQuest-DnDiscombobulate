<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
</script>

<template>
  <RouterView />
  <footer class="app-footer">
    <p>{{ t('app.disclaimer') }}</p>
  </footer>
</template>

<style>
#app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.app-footer {
  padding: 16px clamp(16px, 8vw, 120px);
  border-top: 1px solid var(--p-surface-700);
  color: var(--p-text-muted-color);
  font-size: var(--eq-text-sm);
}
.app-footer p {
  margin: 0;
}
body {
  margin: 0;
  background: var(--p-surface-900);
  color: var(--p-text-color);
  font-family: var(--eq-font-body);
  font-size: var(--eq-text-md);
  line-height: var(--eq-leading-body);
}
h1,
h2 {
  font-family: var(--eq-font-display);
  line-height: var(--eq-leading-tight);
}
a {
  color: var(--p-primary-color);
  text-underline-offset: 3px;
}
a:hover {
  color: var(--p-primary-hover-color);
}
input:-webkit-autofill {
  -webkit-text-fill-color: var(--p-form-field-color);
  box-shadow: 0 0 0 1000px var(--p-form-field-background) inset;
  caret-color: var(--p-form-field-color);
}
</style>
