<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { loginInputSchema } from '@epiquest/shared';
import { ApiError } from '../api/client.ts';
import BrandLockup from '../components/BrandLockup.vue';
import FieldError from '../components/FieldError.vue';
import HexArt from '../components/HexArt.vue';
import HexBackdrop from '../components/HexBackdrop.vue';
import PasswordInput from '../components/PasswordInput.vue';
import { login } from '../session.ts';

definePage({ meta: { guestOnly: true } });
const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const heading = ref<HTMLElement | null>(null);
onMounted(() => {
  document.title = t('auth.login.pageTitle');
  heading.value?.focus();
});

const email = ref('');
const password = ref('');
const errors = ref<Partial<Record<'email' | 'password', string>>>({});
const serverError = ref<string | null>(null);
const pending = ref(false);

function safeRedirect(value: unknown): string {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/\\')
    ? value
    : '/';
}

async function submit() {
  serverError.value = null;
  const input = loginInputSchema.safeParse({ email: email.value, password: password.value });
  if (!input.success) {
    errors.value = {};
    for (const issue of input.error.issues) {
      const field = issue.path[0] as 'email' | 'password';
      errors.value[field] ??= `auth.validation.${field}Required`;
    }
    await nextTick();
    const firstInvalid = Object.keys(errors.value)[0];
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
    }
    return;
  }
  errors.value = {};
  pending.value = true;
  try {
    await login(input.data);
  } catch (error) {
    serverError.value =
      error instanceof ApiError
        ? t(error.body.code, error.body.params ?? {})
        : t('server.unreachable');
    return;
  } finally {
    pending.value = false;
  }
  await router.replace(safeRedirect(route.query.redirect));
}
</script>

<template>
  <main class="login">
    <HexBackdrop fade="corner" />
    <section class="login__form">
      <BrandLockup />
      <h1 ref="heading" tabindex="-1">
        {{ t('auth.login.title') }}
      </h1>
      <p class="muted">{{ t('auth.login.tagline') }}</p>
      <Message v-if="serverError" severity="error">{{ serverError }}</Message>
      <form novalidate @submit.prevent="submit">
        <div class="field">
          <label for="email">{{ t('auth.fields.email') }}</label>
          <InputText
            id="email"
            v-model="email"
            type="email"
            autocomplete="email"
            :invalid="!!errors.email"
            :aria-describedby="errors.email ? 'email-error' : undefined"
          />
          <FieldError v-if="errors.email" id="email-error" :message="t(errors.email)" />
        </div>

        <div class="field">
          <label for="password">{{ t('auth.fields.password') }}</label>
          <PasswordInput
            id="password"
            v-model="password"
            autocomplete="current-password"
            :invalid="!!errors.password"
            :described-by="errors.password ? 'password-error' : undefined"
          />
          <FieldError v-if="errors.password" id="password-error" :message="t(errors.password)" />
        </div>

        <Button
          type="submit"
          :loading="pending"
          :label="pending ? t('auth.login.submitting') : t('auth.login.submit')"
        />
      </form>
      <p>
        {{ t('auth.login.noAccount') }}
        <RouterLink to="/register">{{ t('auth.login.createAccount') }}</RouterLink>
      </p>
    </section>
    <HexArt class="login__art" />
  </main>
</template>

<style scoped>
.login {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 80px;
  padding: 0 120px;
}
.login__form {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}
form,
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
form {
  gap: 20px;
}
.field :deep(input) {
  width: 100%;
}
.muted {
  color: var(--p-text-muted-color);
}
@media (max-width: 900px) {
  .login {
    grid-template-columns: 1fr;
    padding: 32px 16px;
  }
  .login__art {
    display: none;
  }
}
</style>
