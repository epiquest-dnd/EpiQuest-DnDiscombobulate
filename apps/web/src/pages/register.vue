<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  registerInputSchema,
} from '@epiquest/shared';
import { ApiError } from '../api/client.ts';
import BrandLockup from '../components/BrandLockup.vue';
import FormErrorSummary from '../components/FormErrorSummary.vue';
import FormField from '../components/FormField.vue';
import HexArt from '../components/HexArt.vue';
import HexBackdrop from '../components/HexBackdrop.vue';
import PasswordInput from '../components/PasswordInput.vue';
import { redirectQuery, safeRedirect } from '../redirect.ts';
import { register } from '../session.ts';

definePage({ meta: { guestOnly: true } });

type Field = 'displayName' | 'email' | 'password';
type FieldError = { key: string; params?: Record<string, unknown> };
type FieldErrors = Partial<Record<Field, FieldError>>;

const FIELDS: Field[] = ['displayName', 'email', 'password'];

const { t } = useI18n();
const router = useRouter();
const route = useRoute();

const heading = ref<HTMLElement | null>(null);
const summary = ref<InstanceType<typeof FormErrorSummary> | null>(null);
const form = ref({ displayName: '', email: '', password: '' });
const errors = ref<FieldErrors>({});
const serverError = ref<string | null>(null);
const pending = ref(false);

const messages = computed(() => {
  const result: Partial<Record<Field, string>> = {};
  for (const field of FIELDS) {
    const error = errors.value[field];
    if (error) {
      result[field] = t(error.key, error.params ?? {});
    }
  }
  return result;
});

const summaryItems = computed(() =>
  FIELDS.flatMap((field) => {
    const message = messages.value[field];
    return message ? [{ fieldId: field, message }] : [];
  }),
);

onMounted(() => {
  document.title = t('app.pageTitle', { page: t('auth.register.pageTitle') });
  heading.value?.focus();
});

function errorFor(field: Field, code: string): FieldError {
  if (field === 'displayName') {
    return code === 'too_big'
      ? { key: 'auth.validation.displayNameTooLong', params: { max: DISPLAY_NAME_MAX_LENGTH } }
      : { key: 'auth.validation.displayNameRequired' };
  }
  if (field === 'email') {
    return form.value.email.trim() === ''
      ? { key: 'auth.validation.emailRequired' }
      : { key: 'auth.validation.emailInvalid' };
  }
  return code === 'too_big'
    ? { key: 'auth.validation.passwordTooLong', params: { max: PASSWORD_MAX_LENGTH } }
    : { key: 'auth.validation.passwordTooShort', params: { min: PASSWORD_MIN_LENGTH } };
}

async function showErrors(next: FieldErrors) {
  errors.value = next;
  await nextTick();
  summary.value?.focus();
}

async function submit() {
  serverError.value = null;
  const input = registerInputSchema.safeParse(form.value);
  if (!input.success) {
    const next: FieldErrors = {};
    for (const issue of input.error.issues) {
      const field = issue.path[0] as Field;
      next[field] ??= errorFor(field, issue.code);
    }
    await showErrors(next);
    return;
  }

  errors.value = {};
  pending.value = true;
  try {
    await register(input.data);
  } catch (error) {
    if (error instanceof ApiError && error.body.code === 'auth.emailTaken') {
      await showErrors({ email: { key: 'auth.emailTaken' } });
    } else if (error instanceof ApiError && error.body.code === 'auth.weakPassword') {
      await showErrors({ password: { key: 'auth.weakPassword', params: error.body.params } });
    } else {
      serverError.value =
        error instanceof ApiError
          ? t(error.body.code, error.body.params ?? {})
          : t('server.unreachable');
    }
    return;
  } finally {
    pending.value = false;
  }
  await router.replace(safeRedirect(route.query.redirect));
}
</script>

<template>
  <main class="register">
    <HexBackdrop fade="corner" />
    <section class="register__form">
      <BrandLockup />
      <div class="register__intro">
        <h1 ref="heading" tabindex="-1">{{ t('auth.register.title') }}</h1>
        <p class="register__tagline">{{ t('auth.register.tagline') }}</p>
      </div>

      <FormErrorSummary ref="summary" :errors="summaryItems" />
      <Message v-if="serverError" severity="error">{{ serverError }}</Message>

      <form class="register__fields" novalidate @submit.prevent="submit">
        <FormField
          id="displayName"
          v-slot="{ id, describedBy, invalid }"
          :label="t('auth.fields.displayName')"
          :hint="t('auth.hints.displayName')"
          :error="messages.displayName"
        >
          <InputText
            :id="id"
            v-model="form.displayName"
            autocomplete="nickname"
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </FormField>

        <FormField
          id="email"
          v-slot="{ id, describedBy, invalid }"
          :label="t('auth.fields.email')"
          :error="messages.email"
        >
          <InputText
            :id="id"
            v-model="form.email"
            type="email"
            autocomplete="email"
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </FormField>

        <FormField
          id="password"
          v-slot="{ id, describedBy, invalid }"
          :label="t('auth.fields.password')"
          :hint="t('auth.hints.password', { min: PASSWORD_MIN_LENGTH })"
          :error="messages.password"
        >
          <PasswordInput
            :id="id"
            v-model="form.password"
            autocomplete="new-password"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </FormField>

        <Button
          type="submit"
          :loading="pending"
          :label="pending ? t('auth.register.submitting') : t('auth.register.submit')"
        />
      </form>

      <p>
        {{ t('auth.register.haveAccount') }}
        <RouterLink :to="{ path: '/login', query: redirectQuery(route.query) }">{{
          t('auth.register.signIn')
        }}</RouterLink>
      </p>
    </section>
    <HexArt class="register__art" :tilt="14" />
  </main>
</template>

<style scoped>
.register {
  flex-grow: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: 80px;
  padding: 48px 120px;
  box-sizing: border-box;
}
.register__form {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.register__intro {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.register__intro h1 {
  margin: 0;
}
.register__tagline {
  margin: 0;
  color: var(--p-text-muted-color);
}
.register__fields {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

@media (max-width: 900px) {
  .register {
    grid-template-columns: 1fr;
    padding: 32px 16px;
  }
  .register__art {
    display: none;
  }
}
</style>
