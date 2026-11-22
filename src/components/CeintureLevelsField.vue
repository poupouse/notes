<script setup lang="ts">
import Button from 'primevue/button';
import { ref, watch } from 'vue';

import type { CeintureLevel } from '../domain';
import { ceintureColor } from '../domain/ceintures';
import type { AppModalField } from '../ui/app-modal';

const props = defineProps<{
  field: Extract<AppModalField, { kind: 'ceinture-levels' }>;
}>();

const levels = ref<CeintureLevel[]>([]);
const removed = ref<{ level: CeintureLevel; index: number }[]>([]);

watch(() => props.field, (field) => {
  levels.value = field.levels.map((level, index) => ({ ...level, color: ceintureColor(level, index) }));
  removed.value = [];
}, { immediate: true });

const add = (): void => {
  levels.value.push({ id: `draft-${crypto.randomUUID()}`, name: '', color: '#7b9a87', sortOrder: levels.value.length });
};

const remove = (index: number): void => {
  if (levels.value.length <= 1) return;
  removed.value.push({ level: levels.value.splice(index, 1)[0], index });
};

const undoRemove = (): void => {
  const last = removed.value.pop();
  if (last) levels.value.splice(Math.min(last.index, levels.value.length), 0, last.level);
};

const move = (index: number, direction: number): void => {
  const destination = index + direction;
  if (destination < 0 || destination >= levels.value.length) return;
  levels.value.splice(destination, 0, levels.value.splice(index, 1)[0]);
};
</script>

<template>
  <section class="ceinture-levels-field">
    <input
      type="hidden"
      :name="field.name"
      :value="JSON.stringify(levels)"
    >
    <div class="ceinture-editor-toolbar">
      <strong>{{ levels.length }} ceinture{{ levels.length > 1 ? 's' : '' }}</strong>
      <Button
        unstyled
        type="button"
        class="secondary-button"
        label="+ Ajouter une ceinture"
        @click="add"
      />
    </div>
    <p class="form-hint">
      Du plus facile au plus difficile. Chaque catégorie possède sa propre liste.
    </p>
    <div class="ceinture-editor-list">
      <div
        v-for="(level, index) in levels"
        :key="level.id"
        class="ceinture-level-editor ceinture-editable-level"
      >
        <div class="ceinture-editor-row">
          <span class="ceinture-level-position">{{ index + 1 }}</span>
          <label class="form-field ceinture-name-field">
            <span>Nom de la ceinture</span>
            <input
              v-model="level.name"
              type="text"
              required
              placeholder="Ex. Blanche"
              :aria-label="`Nom de la ceinture ${index + 1}`"
            >
          </label>
          <label class="form-field ceinture-color-field">
            <span>Couleur</span>
            <input
              v-model="level.color"
              type="color"
              :aria-label="`Couleur de la ceinture ${index + 1}`"
              :title="level.color"
            >
          </label>
          <div class="ceinture-level-actions">
            <Button
              unstyled
              type="button"
              class="icon-button subtle"
              :disabled="index === 0"
              :aria-label="`Monter la ceinture ${index + 1}`"
              title="Monter"
              @click="move(index, -1)"
            >
              ↑
            </Button>
            <Button
              unstyled
              type="button"
              class="icon-button subtle"
              :disabled="index === levels.length - 1"
              :aria-label="`Descendre la ceinture ${index + 1}`"
              title="Descendre"
              @click="move(index, 1)"
            >
              ↓
            </Button>
            <Button
              unstyled
              type="button"
              class="icon-button subtle danger"
              :disabled="levels.length === 1"
              :aria-label="`Retirer la ceinture ${index + 1}`"
              title="Retirer cette ceinture"
              @click="remove(index)"
            >
              ×
            </Button>
          </div>
        </div>
        <label class="form-field">
          <span>Compétence associée (facultatif)</span>
          <select
            v-model="level.competencyId"
            :aria-label="`Compétence associée à la ceinture ${index + 1}`"
          >
            <option
              v-for="option in field.competencyOptions"
              :key="option.value"
              :value="option.value || undefined"
            >{{ option.label }}</option>
          </select>
        </label>
        <small
          v-if="field.achievementCounts[level.id]"
          class="form-hint"
        >{{ field.achievementCounts[level.id] }} validation(s) enregistrée(s) sur cette ceinture.</small>
      </div>
    </div>
    <div
      v-if="removed.length"
      class="ceinture-removed-notice"
      aria-live="polite"
    >
      <span>{{ removed.length }} ceinture(s) retirée(s) à l’enregistrement.</span>
      <Button
        unstyled
        type="button"
        class="secondary-button"
        label="Annuler le dernier retrait"
        @click="undoRemove"
      />
    </div>
    <p class="form-hint">
      Retirer une ceinture retire ses cases de cette catégorie. Les compétences déjà validées dans les évaluations restent acquises.
    </p>
  </section>
</template>
