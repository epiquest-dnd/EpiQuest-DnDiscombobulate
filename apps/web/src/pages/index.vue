<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import BrandLockup from '../components/BrandLockup.vue';
import HexBackdrop from '../components/HexBackdrop.vue';
import { currentUser, logout } from '../session.ts';

const { t } = useI18n();
const router = useRouter();

const heading = ref<HTMLElement | null>(null);
const pending = ref(false);
const error = ref<string | null>(null);

onMounted(() => {
  document.title = t('home.pageTitle');
  heading.value?.focus();
});

async function signOut() {
  error.value = null;
  pending.value = true;
  try {
    await logout();
  } catch {
    error.value = t('server.unreachable');
    return;
  } finally {
    pending.value = false;
  }
  await router.replace('/login');
}
</script>

<template>
  <main class="home">
    <HexBackdrop fade="corner" />
    <header class="home__header">
      <BrandLockup />
      <Button
        severity="secondary"
        variant="outlined"
        :loading="pending"
        :label="t('home.signOut')"
        @click="signOut"
      />
    </header>
    <section class="home__content">
      <h1 ref="heading" tabindex="-1">
        {{ t('home.greeting', { name: currentUser?.displayName ?? '' }) }}
      </h1>
      <p class="home__lead">{{ t('home.placeholder') }}</p>
      <Message v-if="error" severity="error">{{ error }}</Message>
    </section>
  </main>
</template>

<style scoped>
.home {
  min-height: 100vh;
  box-sizing: border-box;
  padding: 32px clamp(16px, 8vw, 120px);
  display: flex;
  flex-direction: column;
  gap: 64px;
}
.home__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.home__content {
  max-width: 640px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.home__content h1 {
  margin: 0;
}
.home__lead {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
