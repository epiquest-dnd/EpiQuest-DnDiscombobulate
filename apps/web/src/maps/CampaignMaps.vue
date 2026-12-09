<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import {
  createMapInputSchema,
  MAP_DEFAULT_CELL_FT,
  type GridTypeDto,
  type MapSummaryDto,
} from '@epiquest/shared';
import { apiErrorMessage } from '../api/errors.ts';
import { createMap, listMaps } from '../api/maps.ts';
import FormField from '../components/FormField.vue';
import { mapFieldErrors, type MapField, type MapFieldErrors } from './map-form.ts';

const props = defineProps<{ campaignId: string; isGameMaster: boolean }>();

const { t } = useI18n();
const router = useRouter();

const maps = ref<MapSummaryDto[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const creating = ref(false);
const saving = ref(false);
const saveError = ref<string | null>(null);
const formErrors = ref<MapFieldErrors>({});
const form = ref({
  name: '',
  gridType: 'square' as GridTypeDto,
  widthCells: '20',
  heightCells: '15',
  cellPx: '100',
});

const FIELD_ORDER: MapField[] = ['name', 'widthCells', 'heightCells', 'cellPx'];
const fieldIds: Record<MapField, string> = {
  name: 'map-name',
  widthCells: 'map-width',
  heightCells: 'map-height',
  cellPx: 'map-cell-px',
};

const messages = computed(() =>
  Object.fromEntries(
    FIELD_ORDER.map((field) => {
      const error = formErrors.value[field];
      return [field, error && t(error.key, error.params)];
    }),
  ),
);

function translate(failure: unknown) {
  const { key, params } = apiErrorMessage(failure);
  return t(key, params);
}

onMounted(async () => {
  try {
    maps.value = await listMaps(props.campaignId);
  } catch (failure) {
    loadError.value = translate(failure);
  } finally {
    loading.value = false;
  }
});

async function startCreating() {
  creating.value = true;
  formErrors.value = {};
  saveError.value = null;
  await nextTick();
  document.getElementById(fieldIds.name)?.focus();
}

async function submit() {
  saveError.value = null;
  const input = createMapInputSchema.safeParse({
    name: form.value.name,
    gridType: form.value.gridType,
    widthCells: Number(form.value.widthCells),
    heightCells: Number(form.value.heightCells),
    cellPx: Number(form.value.cellPx),
    cellFt: MAP_DEFAULT_CELL_FT,
  });
  if (!input.success) {
    formErrors.value = mapFieldErrors(input.error.issues);
    const first = FIELD_ORDER.find((field) => formErrors.value[field]);
    await nextTick();
    if (first) document.getElementById(fieldIds[first])?.focus();
    return;
  }
  formErrors.value = {};
  saving.value = true;
  try {
    const map = await createMap(props.campaignId, input.data);
    await router.push(`/campaigns/${props.campaignId}/maps/${map.id}`);
  } catch (failure) {
    saveError.value = translate(failure);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="maps" aria-labelledby="maps-title">
    <h2 id="maps-title">{{ t('maps.list.title') }}</h2>
    <p v-if="loading" role="status">{{ t('maps.list.loading') }}</p>
    <Message v-else-if="loadError" severity="error">{{ loadError }}</Message>
    <template v-else>
      <p v-if="maps.length === 0" class="muted">
        {{ isGameMaster ? t('maps.list.emptyGameMaster') : t('maps.list.emptyPlayer') }}
      </p>
      <ul v-else class="maps__list">
        <li v-for="map in maps" :key="map.id">
          <RouterLink v-if="isGameMaster" :to="`/campaigns/${campaignId}/maps/${map.id}`">
            {{ map.name }}
          </RouterLink>
          <span v-else class="maps__name">{{ map.name }}</span>
          <span class="muted">
            {{
              t(`maps.gridSize.${map.gridType}`, { width: map.widthCells, height: map.heightCells })
            }}
          </span>
          <Tag v-if="map.active" :value="t('maps.active')" severity="success" />
        </li>
      </ul>
    </template>

    <template v-if="isGameMaster">
      <Button
        v-if="!creating"
        severity="secondary"
        variant="outlined"
        :label="t('maps.create.open')"
        @click="startCreating"
      />
      <form v-else class="maps__form" novalidate @submit.prevent="submit">
        <h3>{{ t('maps.create.title') }}</h3>
        <Message v-if="saveError" severity="error">{{ saveError }}</Message>
        <FormField :id="fieldIds.name" :label="t('maps.fields.name')" :error="messages.name">
          <template #default="{ id, describedBy, invalid }">
            <InputText
              :id="id"
              v-model="form.name"
              autocomplete="off"
              :invalid="invalid"
              :aria-describedby="describedBy"
            />
          </template>
        </FormField>
        <fieldset class="maps__grid-type">
          <legend>{{ t('maps.fields.gridType') }}</legend>
          <label v-for="type in ['square', 'hex'] as const" :key="type">
            <input v-model="form.gridType" type="radio" name="grid-type" :value="type" />
            {{ t(`maps.gridTypes.${type}`) }}
          </label>
        </fieldset>
        <div class="maps__dimensions">
          <FormField
            :id="fieldIds.widthCells"
            :label="t('maps.fields.widthCells')"
            :error="messages.widthCells"
          >
            <template #default="{ id, describedBy, invalid }">
              <InputText
                :id="id"
                v-model="form.widthCells"
                type="number"
                inputmode="numeric"
                :invalid="invalid"
                :aria-describedby="describedBy"
              />
            </template>
          </FormField>
          <FormField
            :id="fieldIds.heightCells"
            :label="t('maps.fields.heightCells')"
            :error="messages.heightCells"
          >
            <template #default="{ id, describedBy, invalid }">
              <InputText
                :id="id"
                v-model="form.heightCells"
                type="number"
                inputmode="numeric"
                :invalid="invalid"
                :aria-describedby="describedBy"
              />
            </template>
          </FormField>
        </div>
        <FormField
          :id="fieldIds.cellPx"
          :label="t('maps.fields.cellPx')"
          :hint="t('maps.fields.cellPxHint')"
          :error="messages.cellPx"
        >
          <template #default="{ id, describedBy, invalid }">
            <InputText
              :id="id"
              v-model="form.cellPx"
              type="number"
              inputmode="numeric"
              :invalid="invalid"
              :aria-describedby="describedBy"
            />
          </template>
        </FormField>
        <div class="maps__actions">
          <Button
            type="submit"
            :loading="saving"
            :label="saving ? t('maps.create.submitting') : t('maps.create.submit')"
          />
          <Button
            severity="secondary"
            variant="text"
            :label="t('maps.create.cancel')"
            @click="creating = false"
          />
        </div>
      </form>
    </template>
  </section>
</template>

<style scoped>
.maps,
.maps__form {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}
.maps__form {
  align-items: stretch;
}
.maps h2,
.maps h3 {
  margin: 0;
}
.maps__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.maps__list li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.maps__name {
  font-weight: 600;
}
.maps__grid-type {
  border: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
}
.maps__grid-type legend {
  font-weight: 600;
  padding: 0;
  margin-bottom: 6px;
}
.maps__grid-type label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.maps__dimensions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 16px;
}
.maps__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
</style>
