<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import Message from 'primevue/message';
import {
  ABILITIES,
  SKILL_IDS,
  type Ability,
  type CharacterComputation,
  type CharacterDraftInput,
  type Skill,
} from '@epiquest/shared';
import { diceExpression, ROLL_MODES, ruleName, type RollMode } from '../character-sheet.ts';
import type { RollRequest } from '../dice-rolls.ts';
import RollButton from './RollButton.vue';

// Fiche de personnage (#33) : affiche tout ce que calcule le moteur et demande les jets.
// Ne charge rien : la page lui passe le brouillon et le résultat de l'API.
const props = defineProps<{ draft: CharacterDraftInput; computation: CharacterComputation }>();
const emit = defineEmits<{ roll: [request: RollRequest] }>();

const { t } = useI18n();
const mode = ref<RollMode>('normal');

const sheet = computed(() => props.computation.sheet);
const slots = computed(() =>
  (sheet.value?.spellcasting?.slots ?? [])
    .map((count, index) => ({ level: index + 1, count }))
    .filter(({ count }) => count > 0),
);

// Une forme et un texte pour chaque maîtrise : jamais la couleur seule.
const PROFICIENCY_ICON = { none: '○', proficient: '●', expertise: '◆' } as const;

const abilityName = (id: Ability) => t(`character.abilities.${id}`);
const skillName = (id: Skill) => t(`character.skills.${id}`);

function rollD20(label: string, modifier: number) {
  const suffix = mode.value === 'normal' ? '' : ` (${t(`character.rollMode.${mode.value}`)})`;
  emit('roll', { label: label + suffix, expression: diceExpression(20, modifier, mode.value) });
}

function rollHitDie(die: number, constitution: number) {
  emit('roll', { label: t('character.hitDie'), expression: diceExpression(die, constitution) });
}
</script>

<template>
  <article class="sheet">
    <div v-if="computation.issues.length > 0">
      <Message severity="error">
        <p class="sheet__issues-title">{{ t('character.issuesTitle') }}</p>
        <ul>
          <li v-for="issue in computation.issues" :key="`${issue.path}:${issue.code}`">
            {{ t(issue.code, issue.params ?? {}) }}
          </li>
        </ul>
      </Message>
    </div>

    <template v-if="sheet">
      <section aria-labelledby="sheet-identity">
        <h2 id="sheet-identity">{{ t('character.identity') }}</h2>
        <dl class="stats">
          <div>
            <dt>{{ t('character.class') }}</dt>
            <dd>{{ ruleName(sheet.classId) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.level') }}</dt>
            <dd>{{ sheet.level }}</dd>
          </div>
          <div v-if="sheet.subclassId">
            <dt>{{ t('character.subclass') }}</dt>
            <dd>{{ ruleName(sheet.subclassId) }}</dd>
          </div>
          <div v-if="draft.speciesId">
            <dt>{{ t('character.species') }}</dt>
            <dd>{{ ruleName(draft.speciesId) }}</dd>
          </div>
          <div v-if="draft.backgroundId">
            <dt>{{ t('character.background') }}</dt>
            <dd>{{ ruleName(draft.backgroundId) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.size') }}</dt>
            <dd>{{ t(`character.sizes.${sheet.size}`) }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="sheet-vitals">
        <h2 id="sheet-vitals">{{ t('character.vitals') }}</h2>
        <dl class="stats">
          <div>
            <dt>{{ t('character.armorClass') }}</dt>
            <dd>
              <span class="stats__big">{{ sheet.armorClass.value }}</span>
              <span class="stats__note">
                {{
                  sheet.armorClass.armorId
                    ? ruleName(sheet.armorClass.armorId)
                    : t(`character.armorBase.${sheet.armorClass.base}`)
                }}
                <template v-if="sheet.armorClass.shieldId">
                  + {{ ruleName(sheet.armorClass.shieldId) }}
                </template>
              </span>
            </dd>
          </div>
          <div>
            <dt>{{ t('character.maxHitPoints') }}</dt>
            <dd class="stats__big">{{ sheet.hitPoints.max }}</dd>
          </div>
          <div>
            <dt>{{ t('character.hitDice') }}</dt>
            <dd class="stats__big">
              {{ sheet.hitPoints.hitDice.count }}d{{ sheet.hitPoints.hitDice.die }}
            </dd>
          </div>
          <div>
            <dt>{{ t('character.speed') }}</dt>
            <dd class="stats__big">{{ t('character.feet', { value: sheet.speedFt }) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.proficiencyBonus') }}</dt>
            <dd class="stats__big">+{{ sheet.proficiencyBonus }}</dd>
          </div>
          <div>
            <dt>{{ t('character.passivePerception') }}</dt>
            <dd class="stats__big">{{ sheet.passivePerception }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="sheet-rolls">
        <h2 id="sheet-rolls">{{ t('character.rollsTitle') }}</h2>
        <p>{{ t('character.rollHint') }}</p>
        <fieldset class="mode">
          <legend>{{ t('character.rollMode.title') }}</legend>
          <label v-for="option in ROLL_MODES" :key="option" class="mode__option">
            <input v-model="mode" type="radio" name="roll-mode" :value="option" />
            {{ t(`character.rollMode.${option}`) }}
          </label>
        </fieldset>
        <div class="roll-grid">
          <RollButton
            :label="t('character.initiative')"
            :modifier="sheet.initiative"
            @click="rollD20(t('character.initiative'), sheet.initiative)"
          />
          <RollButton
            :label="t('character.hitDie')"
            :modifier="sheet.abilities.CON.modifier"
            @click="rollHitDie(sheet.hitPoints.hitDice.die, sheet.abilities.CON.modifier)"
          >
            d{{ sheet.hitPoints.hitDice.die }}
          </RollButton>
          <RollButton
            v-if="sheet.spellcasting"
            :label="t('character.spellAttack')"
            :modifier="sheet.spellcasting.attackBonus"
            @click="rollD20(t('character.spellAttack'), sheet.spellcasting.attackBonus)"
          />
        </div>
      </section>

      <section aria-labelledby="sheet-abilities">
        <h2 id="sheet-abilities">{{ t('character.abilitiesTitle') }}</h2>
        <ul class="roll-grid">
          <li v-for="id in ABILITIES" :key="id" class="ability">
            <h3>{{ abilityName(id) }}</h3>
            <p>
              {{ t('character.score') }}
              <strong class="stats__big">{{ sheet.abilities[id].score }}</strong>
            </p>
            <RollButton
              :context="abilityName(id)"
              :label="t('character.check')"
              :modifier="sheet.abilities[id].modifier"
              @click="
                rollD20(
                  t('character.abilityCheck', { ability: abilityName(id) }),
                  sheet.abilities[id].modifier,
                )
              "
            />
            <RollButton
              :context="abilityName(id)"
              :label="t('character.save')"
              :modifier="sheet.abilities[id].savingThrow.bonus"
              @click="
                rollD20(
                  t('character.savingThrow', { ability: abilityName(id) }),
                  sheet.abilities[id].savingThrow.bonus,
                )
              "
            >
              <template v-if="sheet.abilities[id].savingThrow.proficient">
                <span aria-hidden="true">{{ PROFICIENCY_ICON.proficient }}</span>
                {{ t('character.proficiency.proficient') }}
              </template>
            </RollButton>
          </li>
        </ul>
      </section>

      <section aria-labelledby="sheet-skills">
        <h2 id="sheet-skills">{{ t('character.skillsTitle') }}</h2>
        <ul class="roll-grid roll-grid--tight">
          <li v-for="id in SKILL_IDS" :key="id">
            <RollButton
              :label="skillName(id)"
              :modifier="sheet.skills[id].bonus"
              @click="rollD20(skillName(id), sheet.skills[id].bonus)"
            >
              <span aria-hidden="true">{{ PROFICIENCY_ICON[sheet.skills[id].proficiency] }}</span>
              {{ abilityName(sheet.skills[id].ability) }}
              <template v-if="sheet.skills[id].proficiency !== 'none'">
                · {{ t(`character.proficiency.${sheet.skills[id].proficiency}`) }}
              </template>
            </RollButton>
          </li>
        </ul>
      </section>

      <section v-if="sheet.spellcasting" aria-labelledby="sheet-spells">
        <h2 id="sheet-spells">{{ t('character.spellcasting') }}</h2>
        <dl class="stats">
          <div>
            <dt>{{ t('character.spellAbility') }}</dt>
            <dd>{{ abilityName(sheet.spellcasting.ability) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.spellSaveDc') }}</dt>
            <dd>{{ sheet.spellcasting.saveDc }}</dd>
          </div>
          <div v-if="sheet.spellcasting.cantrips !== null">
            <dt>{{ t('character.cantrips') }}</dt>
            <dd>{{ sheet.spellcasting.cantrips }}</dd>
          </div>
          <div v-if="sheet.spellcasting.preparedSpells !== null">
            <dt>{{ t('character.preparedSpells') }}</dt>
            <dd>{{ sheet.spellcasting.preparedSpells }}</dd>
          </div>
          <div v-for="slot in slots" :key="slot.level">
            <dt>{{ t('character.spellSlots', { level: slot.level }) }}</dt>
            <dd>{{ slot.count }}</dd>
          </div>
          <div v-if="sheet.spellcasting.pactMagic">
            <dt>
              {{ t('character.pactSlots', { level: sheet.spellcasting.pactMagic.slotLevel }) }}
            </dt>
            <dd>{{ sheet.spellcasting.pactMagic.slots }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="sheet-equipment">
        <h2 id="sheet-equipment">{{ t('character.equipment') }}</h2>
        <ul v-if="draft.inventory?.length">
          <li v-for="(entry, index) in draft.inventory" :key="index">
            {{ ruleName(entry.itemId) }}
            <template v-if="(entry.quantity ?? 1) > 1">× {{ entry.quantity }}</template>
            <template v-if="entry.equipped">({{ t('character.equipped') }})</template>
          </li>
        </ul>
        <p v-else>{{ t('character.noEquipment') }}</p>
        <dl class="stats">
          <div>
            <dt>{{ t('character.carried') }}</dt>
            <dd>{{ t('character.pounds', { value: sheet.carrying.weightLb }) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.capacity') }}</dt>
            <dd>{{ t('character.pounds', { value: sheet.carrying.capacityLb }) }}</dd>
          </div>
          <div>
            <dt>{{ t('character.dragLiftPush') }}</dt>
            <dd>{{ t('character.pounds', { value: sheet.carrying.dragLiftPushLb }) }}</dd>
          </div>
        </dl>
        <p v-if="sheet.carrying.overCapacity" class="sheet__warning">
          <span aria-hidden="true">⚠</span> {{ t('character.overCapacity') }}
        </p>
      </section>
    </template>
  </article>
</template>

<style scoped>
.sheet {
  box-sizing: border-box;
  padding: clamp(16px, 4vw, 32px);
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-6);
  border-radius: var(--eq-radius);
  background: var(--p-surface-50);
  color: var(--p-surface-900);
  /* Parchemin clair dans un site sombre : sans ceci, un bouton radio vide paraît coché. */
  color-scheme: light;
}
.sheet section {
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-4);
}
.sheet h2,
.sheet h3,
.sheet p {
  margin: 0;
}
.sheet h3 {
  font-size: var(--eq-text-lg);
}
.sheet ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.sheet__issues-title {
  font-weight: 600;
}
.sheet__warning {
  padding: var(--eq-space-2) var(--eq-space-3);
  border: 2px solid var(--p-red-500);
  border-radius: 8px;
  color: var(--p-red-600);
  font-weight: 600;
}
.stats {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(150px, 100%), 1fr));
  gap: var(--eq-space-4);
}
.stats dt,
.stats__note {
  color: var(--p-surface-500);
  font-size: var(--eq-text-sm);
}
.stats dd {
  margin: 0;
  font-weight: 600;
}
.stats__note {
  display: block;
  font-weight: 400;
}
.stats .stats__big,
.stats__big {
  font-size: var(--eq-text-xl);
}
.mode {
  margin: 0;
  padding: var(--eq-space-2) var(--eq-space-4);
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--eq-space-5);
  border: 1px solid var(--p-surface-500);
  border-radius: 8px;
}
.mode legend {
  padding: 0 var(--eq-space-2);
  font-weight: 600;
}
.mode__option {
  min-height: var(--eq-target-min);
  display: flex;
  align-items: center;
  gap: var(--eq-space-2);
  cursor: pointer;
}
.mode__option input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--p-surface-900);
  scroll-margin-block: 24px 200px;
}
.mode__option input:focus-visible {
  outline: 3px solid var(--p-surface-900);
  outline-offset: 2px;
}
.roll-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: var(--eq-space-4);
}
.roll-grid--tight {
  gap: var(--eq-space-2) var(--eq-space-4);
}
.ability {
  padding: var(--eq-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--eq-space-2);
  border: 1px solid var(--p-surface-300);
  border-radius: var(--eq-radius);
}
</style>
