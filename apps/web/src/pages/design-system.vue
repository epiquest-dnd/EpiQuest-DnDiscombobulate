<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Listbox from 'primevue/listbox';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import BrandLockup from '../components/BrandLockup.vue';
import FormField from '../components/FormField.vue';
import PasswordInput from '../components/PasswordInput.vue';

definePage({ meta: { public: true } });

const { t } = useI18n();
const heading = ref<HTMLElement | null>(null);

onMounted(() => {
  document.title = t('app.pageTitle', { page: t('designSystem.pageTitle') });
  heading.value?.focus();
});

const swatches = [
  { key: 'navy', hex: '#14213D' },
  { key: 'gold', hex: '#F2A900' },
  { key: 'ember', hex: '#B3361C' },
  { key: 'emberLight', hex: '#E8A496' },
  { key: 'stone', hex: '#5C5C5C' },
  { key: 'parchment', hex: '#F6EFDF' },
];

const typeScale = ['3xl', '2xl', 'xl', 'lg', 'md', 'sm'] as const;

const characterName = ref('Mira Thornwood');
const backstory = ref('');
const password = ref('');

const classes = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'wizard'] as const;
const classOptions = computed(() =>
  classes.map((value) => ({ value, label: t(`designSystem.list.classes.${value}`) })),
);
const chosenClass = ref<string>('bard');

const party = [
  { name: 'Mira', role: 'bard' },
  { name: 'Oren', role: 'fighter' },
  { name: 'Sable', role: 'wizard' },
] as const;

const activeTab = ref('abilities');

const dialogOpen = ref(false);
const dialogTrigger = ref<{ $el: HTMLElement } | null>(null);
const combatStarted = ref(false);

function openDialog() {
  dialogOpen.value = true;
}

async function restoreFocus() {
  await nextTick();
  dialogTrigger.value?.$el.focus();
}

function startCombat() {
  combatStarted.value = true;
  dialogOpen.value = false;
}
</script>

<template>
  <main class="ds">
    <header class="ds__header">
      <BrandLockup />
      <h1 ref="heading" tabindex="-1">{{ t('designSystem.title') }}</h1>
      <p class="ds__lead">{{ t('designSystem.intro') }}</p>
    </header>

    <section class="ds__section" aria-labelledby="ds-colors">
      <h2 id="ds-colors">{{ t('designSystem.colors.title') }}</h2>
      <p class="ds__muted">{{ t('designSystem.colors.intro') }}</p>
      <ul class="ds__swatches">
        <li v-for="swatch in swatches" :key="swatch.key" class="ds__swatch">
          <span class="ds__chip" :style="{ background: swatch.hex }" aria-hidden="true" />
          <span class="ds__swatch-name">{{ t(`designSystem.colors.${swatch.key}.name`) }}</span>
          <code>{{ swatch.hex }}</code>
          <span class="ds__muted">{{ t(`designSystem.colors.${swatch.key}.usage`) }}</span>
        </li>
      </ul>
    </section>

    <section class="ds__section" aria-labelledby="ds-type">
      <h2 id="ds-type">{{ t('designSystem.type.title') }}</h2>
      <ul class="ds__type">
        <li v-for="size in typeScale" :key="size" :class="`ds__type-${size}`">
          <span class="ds__type-label">--eq-text-{{ size }}</span>
          <span>{{ t('designSystem.type.sample') }}</span>
        </li>
      </ul>
    </section>

    <section class="ds__section" aria-labelledby="ds-buttons">
      <h2 id="ds-buttons">{{ t('designSystem.buttons.title') }}</h2>
      <div class="ds__row">
        <Button :label="t('designSystem.buttons.primary')" />
        <Button
          :label="t('designSystem.buttons.secondary')"
          severity="secondary"
          variant="outlined"
        />
        <Button :label="t('designSystem.buttons.text')" variant="text" />
        <Button :label="t('designSystem.buttons.danger')" severity="danger" />
      </div>
    </section>

    <section class="ds__section" aria-labelledby="ds-fields">
      <h2 id="ds-fields">{{ t('designSystem.fields.title') }}</h2>
      <div class="ds__fields">
        <FormField
          id="ds-name"
          v-slot="{ id, describedBy, invalid }"
          :label="t('designSystem.fields.name')"
          :hint="t('designSystem.fields.nameHint')"
        >
          <InputText
            :id="id"
            v-model="characterName"
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </FormField>
        <FormField
          id="ds-backstory"
          v-slot="{ id, describedBy, invalid }"
          :label="t('designSystem.fields.backstory')"
          :error="t('designSystem.fields.backstoryError')"
        >
          <InputText
            :id="id"
            v-model="backstory"
            :invalid="invalid"
            :aria-describedby="describedBy"
          />
        </FormField>
        <FormField
          id="ds-password"
          v-slot="{ id, describedBy, invalid }"
          :label="t('auth.fields.password')"
        >
          <PasswordInput
            :id="id"
            v-model="password"
            autocomplete="new-password"
            :invalid="invalid"
            :described-by="describedBy"
          />
        </FormField>
      </div>
    </section>

    <section class="ds__section" aria-labelledby="ds-list">
      <h2 id="ds-list">{{ t('designSystem.list.title') }}</h2>
      <div class="ds__columns">
        <div class="ds__column">
          <h3 id="ds-list-classes">{{ t('designSystem.list.chooseClass') }}</h3>
          <Listbox
            v-model="chosenClass"
            :options="classOptions"
            option-label="label"
            option-value="value"
            aria-labelledby="ds-list-classes"
            class="ds__listbox"
          />
          <p class="ds__muted" aria-live="polite">
            {{
              t('designSystem.list.chosen', {
                name: t(`designSystem.list.classes.${chosenClass}`),
              })
            }}
          </p>
        </div>
        <div class="ds__column">
          <h3>{{ t('designSystem.list.party') }}</h3>
          <ul class="ds__party">
            <li v-for="member in party" :key="member.name">
              <span class="ds__party-name">{{ member.name }}</span>
              <span class="ds__muted">{{ t(`designSystem.list.classes.${member.role}`) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="ds__section" aria-labelledby="ds-tabs">
      <h2 id="ds-tabs">{{ t('designSystem.tabs.title') }}</h2>
      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="abilities">{{ t('designSystem.tabs.abilities') }}</Tab>
          <Tab value="skills">{{ t('designSystem.tabs.skills') }}</Tab>
          <Tab value="inventory">{{ t('designSystem.tabs.inventory') }}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="abilities">
            <p>{{ t('designSystem.tabs.abilitiesText') }}</p>
          </TabPanel>
          <TabPanel value="skills">
            <p>{{ t('designSystem.tabs.skillsText') }}</p>
          </TabPanel>
          <TabPanel value="inventory">
            <p>{{ t('designSystem.tabs.inventoryText') }}</p>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </section>

    <section class="ds__section" aria-labelledby="ds-dialog">
      <h2 id="ds-dialog">{{ t('designSystem.dialog.title') }}</h2>
      <div class="ds__row">
        <Button
          ref="dialogTrigger"
          :label="t('designSystem.dialog.open')"
          aria-haspopup="dialog"
          @click="openDialog"
        />
        <p v-if="combatStarted" class="ds__muted" role="status">
          {{ t('designSystem.dialog.started') }}
        </p>
      </div>
      <Dialog
        v-model:visible="dialogOpen"
        modal
        :header="t('designSystem.dialog.header')"
        :draggable="false"
        class="ds__dialog"
        @after-hide="restoreFocus"
      >
        <p>{{ t('designSystem.dialog.body') }}</p>
        <template #footer>
          <Button
            :label="t('designSystem.dialog.cancel')"
            variant="text"
            @click="dialogOpen = false"
          />
          <Button :label="t('designSystem.dialog.confirm')" @click="startCombat" />
        </template>
      </Dialog>
    </section>
  </main>
</template>

<style scoped>
.ds {
  max-width: var(--eq-content-max);
  margin: 0 auto;
  padding: var(--eq-space-7) clamp(var(--eq-space-4), 5vw, var(--eq-space-8));
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-7);
}
.ds__header {
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-4);
}
.ds__header h1 {
  margin: 0;
  font-size: var(--eq-text-3xl);
}
.ds__lead {
  margin: 0;
  max-width: 62ch;
  font-size: var(--eq-text-lg);
  color: var(--p-text-muted-color);
}
.ds__section {
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-4);
}
.ds__section h2 {
  margin: 0;
  font-size: var(--eq-text-2xl);
}
.ds__section h3 {
  margin: 0;
  font-size: var(--eq-text-lg);
}
.ds__muted {
  margin: 0;
  color: var(--p-text-muted-color);
}
.ds__swatches {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
  gap: var(--eq-space-4);
}
.ds__swatch {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  column-gap: var(--eq-space-3);
  row-gap: var(--eq-space-1);
  align-items: center;
}
.ds__chip {
  grid-row: span 3;
  width: 48px;
  height: 48px;
  border-radius: var(--eq-radius);
  border: var(--eq-stroke) solid var(--p-surface-400);
}
.ds__swatch-name {
  font-weight: 600;
}
.ds__type {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-3);
}
.ds__type li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--eq-space-4);
  overflow-wrap: anywhere;
}
.ds__type-label {
  min-width: 10ch;
  font-family: var(--eq-font-dice);
  font-size: var(--eq-text-sm);
  color: var(--p-text-muted-color);
}
.ds__type-3xl span:last-child {
  font-family: var(--eq-font-display);
  font-size: var(--eq-text-3xl);
}
.ds__type-2xl span:last-child {
  font-family: var(--eq-font-display);
  font-size: var(--eq-text-2xl);
}
.ds__type-xl span:last-child {
  font-size: var(--eq-text-xl);
}
.ds__type-lg span:last-child {
  font-size: var(--eq-text-lg);
}
.ds__type-sm span:last-child {
  font-size: var(--eq-text-sm);
}
.ds__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--eq-space-3);
}
.ds__fields {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-4);
}
.ds__columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: var(--eq-space-6);
}
.ds__column {
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-3);
}
.ds__listbox {
  width: 100%;
}
.ds__party {
  margin: 0;
  padding: 0;
  list-style: none;
  border: var(--eq-stroke) solid var(--p-surface-400);
  border-radius: var(--eq-radius);
}
.ds__party li {
  display: flex;
  justify-content: space-between;
  gap: var(--eq-space-3);
  padding: var(--eq-space-3) var(--eq-space-4);
}
.ds__party li + li {
  border-top: 1px solid var(--p-surface-400);
}
.ds__party-name {
  font-weight: 600;
}
:global(.ds__dialog) {
  width: min(480px, calc(100vw - 2 * var(--eq-space-4)));
}
</style>
