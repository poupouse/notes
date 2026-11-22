<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';

import type { CeintureStudentSnapshot, CeinturesPageSnapshot } from '../ui/ceintures-page';

const { snapshot } = defineProps<{
  snapshot: CeinturesPageSnapshot;
}>();

const emit = defineEmits<{
  (event: 'search', value: string): void;
  (event: 'select-category', categoryId: string): void;
  (event: 'create'): void;
  (event: 'edit', categoryId: string): void;
  (event: 'remove', categoryId: string): void;
  (event: 'toggle-achievement', studentId: string, levelId: string): void;
}>();

const updateSearch = (value: string | undefined): void => emit('search', value ?? '');
const isAchieved = (student: CeintureStudentSnapshot, levelId: string): boolean =>
  student.achievedLevelIds.includes(levelId);
</script>

<template>
  <main class="workspace evaluation-workspace ceinture-workspace">
    <header class="page-header">
      <div>
        <p class="eyebrow">
          Évaluation / Ceinture
        </p>
        <h1>Ceinture</h1>
        <p class="subtitle">
          Créez plusieurs progressions de ceintures et cochez chaque niveau dès qu’il est réussi.
        </p>
      </div>
      <Button
        unstyled
        class="primary-button"
        @click="emit('create')"
      >
        <span class="icon"><svg
          viewBox="0 0 24 24"
          aria-hidden="true"
        ><path d="M12 5v14M5 12h14" /></svg></span>
        Nouvelle catégorie
      </Button>
    </header>

    <div class="evaluation-tools">
      <label class="search-field">
        <span class="icon"><svg
          viewBox="0 0 24 24"
          aria-hidden="true"
        ><circle
          cx="11"
          cy="11"
          r="8"
        /><path d="m21 21-4.35-4.35" /></svg></span>
        <InputText
          unstyled
          type="search"
          :model-value="snapshot.search"
          placeholder="Rechercher un élève…"
          aria-label="Rechercher un élève"
          @update:model-value="updateSearch"
        />
      </label>
    </div>

    <section
      v-if="snapshot.categories.length"
      class="ceinture-category-section"
    >
      <div class="ceinture-category-tabs">
        <div
          v-for="category in snapshot.categories"
          :key="category.id"
          class="ceinture-category-tab-wrap"
        >
          <Button
            unstyled
            class="ceinture-category-tab"
            :class="{ active: category.selected }"
            @click="emit('select-category', category.id)"
          >
            <span class="ceinture-tab-mark">✓</span>
            <span>{{ category.name }}</span>
            <small>{{ category.levels.length }} niveaux</small>
          </Button>
          <span class="ceinture-category-actions">
            <Button
              unstyled
              class="icon-button subtle"
              title="Modifier la catégorie et ses couleurs"
              aria-label="Modifier la catégorie et ses couleurs"
              @click="emit('edit', category.id)"
            >
              <span class="icon"><svg
                viewBox="0 0 24 24"
                aria-hidden="true"
              ><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg></span>
            </Button>
            <Button
              unstyled
              class="icon-button subtle danger"
              title="Supprimer la catégorie"
              aria-label="Supprimer la catégorie"
              @click="emit('remove', category.id)"
            >
              <span class="icon"><svg
                viewBox="0 0 24 24"
                aria-hidden="true"
              ><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></svg></span>
            </Button>
          </span>
        </div>
      </div>
    </section>

    <section
      v-if="snapshot.selectedCategoryName"
      class="evaluation-grid-card ceinture-card"
    >
      <div class="grid-help">
        <strong>{{ snapshot.selectedCategoryName }}</strong>
        <span>{{ snapshot.totalStudentCount }} élèves</span>
        <span>Du plus facile au moins facile</span>
        <span>Cochez une case quand la ceinture est réussie</span>
      </div>
      <div class="ceinture-table-scroll">
        <table class="ceinture-table">
          <thead>
            <tr>
              <th class="ceinture-student-column">
                Élève
              </th>
              <th
                v-for="(level, index) in snapshot.categories.find((category) => category.selected)?.levels ?? []"
                :key="level.id"
              >
                <div class="ceinture-header">
                  <i
                    class="ceinture-color-swatch"
                    :style="{ backgroundColor: level.color }"
                  />
                  <strong>{{ level.name }}</strong>
                  <small>{{ index + 1 }}</small>
                  <small
                    v-if="level.competencyLabel"
                    class="ceinture-competency-link"
                    :title="`${level.competencyLabel} · validation avec le code 1`"
                  >{{ level.competencyCode || 'Compétence' }} → 1</small>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="student in snapshot.students"
              :key="student.id"
            >
              <th class="ceinture-student-column">
                {{ student.firstName }}
              </th>
              <td
                v-for="level in snapshot.categories.find((category) => category.selected)?.levels ?? []"
                :key="level.id"
                class="ceinture-check-cell"
                :style="{ backgroundColor: `${level.color}14` }"
              >
                <label :aria-label="`${student.firstName} · ${level.name}`">
                  <input
                    type="checkbox"
                    :checked="isAchieved(student, level.id)"
                    :aria-label="`${student.firstName} · ceinture ${level.name}`"
                    @change="emit('toggle-achievement', student.id, level.id)"
                  >
                  <span class="ceinture-checkmark">✓</span>
                </label>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section
      v-else
      class="empty-state ceinture-empty"
    >
      <span class="icon"><svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      ><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></svg></span>
      <h3>Votre première catégorie de ceintures</h3>
      <p>Choisissez les ceintures de chaque catégorie : leur nombre, leur nom et leur couleur sont modifiables.</p>
      <Button
        unstyled
        class="primary-button"
        @click="emit('create')"
      >
        <span class="icon"><svg
          viewBox="0 0 24 24"
          aria-hidden="true"
        ><path d="M12 5v14M5 12h14" /></svg></span>
        Nouvelle catégorie
      </Button>
    </section>
  </main>
</template>
