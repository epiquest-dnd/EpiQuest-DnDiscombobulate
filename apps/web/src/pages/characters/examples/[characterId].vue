<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import Message from 'primevue/message';
import {
  referenceCharacters,
  type CharacterComputation,
  type CharacterDraftInput,
} from '@epiquest/shared';
import { computeCharacter } from '../../../api/characters.ts';
import { apiErrorMessage } from '../../../api/errors.ts';
import CharacterSheet from '../../../components/CharacterSheet.vue';
import RollLog from '../../../components/RollLog.vue';
import { useDiceRolls } from '../../../dice-rolls.ts';

// Fiches d'exemple : les personnages de référence du moteur, calculés par l'API. La fiche d'un
// personnage enregistré reprendra CharacterSheet et RollLog quand l'enregistrement existera.

const { t } = useI18n();
const route = useRoute('/characters/examples/[characterId]');
const examples: Record<string, CharacterDraftInput> = referenceCharacters;

const heading = ref<HTMLElement | null>(null);
const computation = ref<CharacterComputation | null>(null);
const loadError = ref<string | null>(null);
const { entries, failure, roll } = useDiceRolls();

const characterId = computed(() => route.params.characterId);
const draft = computed(() =>
  Object.hasOwn(examples, characterId.value) ? examples[characterId.value] : undefined,
);
const name = computed(() =>
  draft.value ? t(`character.examples.names.${characterId.value}`) : t('character.notFoundTitle'),
);

watch(
  characterId,
  async (id) => {
    // En quittant la page, le paramètre disparaît avant le composant.
    if (!id) return;
    document.title = t('app.pageTitle', { page: name.value });
    computation.value = null;
    loadError.value = null;
    await nextTick();
    heading.value?.focus();
    if (!draft.value) return;
    try {
      const result = await computeCharacter(draft.value);
      // Une réponse en retard ne remplace pas le personnage choisi entre-temps.
      if (id === characterId.value) computation.value = result;
    } catch (error) {
      if (id !== characterId.value) return;
      const { key, params } = apiErrorMessage(error);
      loadError.value = t(key, params);
    }
  },
  { immediate: true },
);
</script>

<template>
  <main class="character">
    <RouterLink to="/">{{ t('campaigns.detail.back') }}</RouterLink>
    <h1 ref="heading" tabindex="-1">{{ name }}</h1>
    <nav :aria-label="t('character.examples.title')">
      <ul class="character__examples">
        <li v-for="(_, id) in referenceCharacters" :key="id">
          <RouterLink :to="`/characters/examples/${id}`">
            {{ t(`character.examples.names.${id}`) }}
          </RouterLink>
        </li>
      </ul>
    </nav>

    <p v-if="!draft">{{ t('character.notFound') }}</p>
    <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
    <p v-else-if="!computation" role="status">{{ t('character.loading') }}</p>
    <template v-else>
      <CharacterSheet :key="characterId" :draft="draft" :computation="computation" @roll="roll" />
      <RollLog :entries="entries" :failure="failure" />
    </template>
  </main>
</template>

<style scoped>
.character {
  flex-grow: 1;
  box-sizing: border-box;
  width: 100%;
  max-width: calc(var(--eq-content-max) + 64px);
  margin: 0 auto;
  padding: 32px clamp(16px, 4vw, 32px);
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-5);
}
.character h1 {
  margin: 0;
}
.character__examples {
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--eq-space-2) var(--eq-space-5);
  list-style: none;
}
.character__examples a {
  min-height: 24px;
  display: inline-block;
}
.character__examples a[aria-current='page'] {
  color: var(--p-text-color);
  font-weight: 700;
  text-decoration: none;
}
</style>
