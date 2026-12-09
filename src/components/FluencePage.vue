<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import type { FluencePageSnapshot } from '../ui/fluence-page';

const props = defineProps<{ snapshot: FluencePageSnapshot }>();
const emit = defineEmits<{
  (event: 'search', value: string): void;
  (event: 'select-student', value: string): void;
  (event: 'create'): void;
  (event: 'edit', id: string): void;
  (event: 'remove', id: string): void;
  (event: 'edit-score', studentId: string, sessionId: string): void;
}>();
const index = computed(() => new Map(props.snapshot.cells.map((cell) => [JSON.stringify([cell.studentId, cell.sessionId]), cell])));
const cellFor = (studentId: string, sessionId: string) => index.value.get(JSON.stringify([studentId, sessionId]));
const history = computed(() => props.snapshot.sessions.flatMap((session) => {
  const cell = cellFor(props.snapshot.selectedStudentId, session.id);
  return cell ? [{ ...session, ...cell }] : [];
}));
const points = computed(() => {
  const readings = history.value.filter((item) => item.wordsCorrect !== undefined && !item.absent);
  const max = Math.max(150, ...readings.map((item) => Math.max(item.wordsCorrect ?? 0, item.green))) * 1.1;
  const first = readings.length ? Date.parse(readings[0].date) : 0;
  const span = readings.length ? Date.parse(readings[readings.length - 1].date) - first : 0;
  return readings.map((item) => ({ ...item,
    x: span ? 50 + (Date.parse(item.date) - first) / span * 600 : 350,
    y: 200 - (item.wordsCorrect ?? 0) / max * 175,
    targetY: 200 - item.green / max * 175,
  }));
});
const scoreLine = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(' '));
const targetLine = computed(() => points.value.map((p) => `${p.x},${p.targetY}`).join(' '));
const selectStudent = (event: Event): void => emit('select-student', (event.target as HTMLSelectElement).value);
</script>

<template>
  <main class="workspace evaluation-workspace fluence-workspace">
    <header class="page-header">
      <div>
        <p class="eyebrow">
          Évaluation / Lecture
        </p>
        <h1>Fluence</h1>
        <p class="subtitle">
          Les mots correctement lus en une minute, au fil des passations.
        </p>
      </div>
      <Button
        unstyled
        class="primary-button"
        @click="emit('create')"
      >
        + Nouvelle passation
      </Button>
    </header>

    <div class="evaluation-tools">
      <label class="search-field">
        <InputText
          unstyled
          type="search"
          :model-value="snapshot.search"
          placeholder="Rechercher un élève…"
          aria-label="Rechercher un élève"
          @update:model-value="emit('search', $event ?? '')"
        />
      </label>
      <div class="fluence-legend">
        <span><i class="danger" /> Accompagnement nécessaire</span>
        <span><i class="warning" /> À consolider</span>
        <span><i class="success" /> Repère atteint</span>
      </div>
    </div>

    <section class="evaluation-grid-card">
      <div class="grid-help">
        <strong>Scores de fluence · mots/min</strong>
        <span>Cliquez sur une case pour saisir un score. Les repères dépendent du niveau et de la date de passation.</span>
      </div>
      <div
        v-if="snapshot.sessions.length"
        class="dictation-table-scroll"
      >
        <table class="dictation-table fluence-table">
          <caption class="sr-only">
            Scores de fluence par élève et date de passation
          </caption>
          <thead>
            <tr>
              <th
                class="dictation-student-column"
                scope="col"
              >
                Élève
              </th>
              <th
                v-for="session in snapshot.sessions"
                :key="session.id"
                scope="col"
              >
                <div class="dictation-header">
                  <strong>{{ session.name }}</strong>
                  <small>{{ session.dateLabel }} · {{ session.defaultGrade }}</small>
                  <small class="fluence-thresholds">{{ session.legend }}</small>
                  <span>
                    <Button
                      unstyled
                      class="text-button"
                      :aria-label="`Modifier ${session.name}`"
                      @click="emit('edit', session.id)"
                    >Modifier</Button>
                    <Button
                      unstyled
                      class="text-button danger"
                      :aria-label="`Supprimer ${session.name}`"
                      @click="emit('remove', session.id)"
                    >Supprimer</Button>
                  </span>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="student in snapshot.students"
              :key="student.id"
            >
              <th
                class="dictation-student-column"
                scope="row"
              >
                <button
                  class="text-button"
                  type="button"
                  @click="emit('select-student', student.id)"
                >
                  {{ student.firstName }}
                </button>
              </th>
              <td
                v-for="session in snapshot.sessions"
                :key="session.id"
              >
                <button
                  type="button"
                  class="fluence-score"
                  :class="cellFor(student.id, session.id)?.tone ?? 'empty'"
                  :aria-label="`${student.firstName}, ${session.name}, ${cellFor(student.id, session.id)?.absent ? 'absent' : cellFor(student.id, session.id)?.wordsCorrect ?? 'non renseigné'} : saisir ou modifier`"
                  :title="cellFor(student.id, session.id)?.legend ?? session.legend"
                  @click="emit('edit-score', student.id, session.id)"
                >
                  <strong>{{ cellFor(student.id, session.id)?.absent ? 'Absent' : cellFor(student.id, session.id)?.wordsCorrect ?? '—' }}</strong>
                  <small v-if="cellFor(student.id, session.id)">{{ cellFor(student.id, session.id)?.grade }} · {{ cellFor(student.id, session.id)?.label }}</small>
                  <small v-else>Saisir</small>
                </button>
              </td>
            </tr>
            <tr v-if="!snapshot.students.length">
              <td :colspan="snapshot.sessions.length + 1">
                Aucun élève à afficher.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-else
        class="empty-state dictation-empty"
      >
        <h2>Commencez le suivi de lecture</h2>
        <p>Créez une passation avec sa date et son niveau, puis saisissez le score de chaque élève.</p>
        <Button
          unstyled
          class="primary-button"
          @click="emit('create')"
        >
          Nouvelle passation
        </Button>
      </div>
    </section>

    <section class="evaluation-grid-card fluence-progress">
      <h2>Progression individuelle</h2>
      <label>Élève
        <select
          :value="snapshot.selectedStudentId"
          @change="selectStudent"
        >
          <option value="">Choisir un élève</option>
          <option
            v-for="student in snapshot.allStudents"
            :key="student.id"
            :value="student.id"
          >{{ student.firstName }}</option>
        </select>
      </label>
      <template v-if="snapshot.selectedStudentId">
        <p v-if="!history.length">
          Aucun score enregistré pour cet élève.
        </p>
        <template v-else>
          <figure
            v-if="points.length"
            class="fluence-chart"
          >
            <svg
              viewBox="0 0 700 240"
              role="img"
              aria-label="Progression des scores de fluence et du repère vert selon les dates. Les valeurs sont détaillées dans le tableau suivant."
            >
              <path
                d="M40 20V200H670"
                fill="none"
                stroke="#c9d2cc"
              />
              <text
                x="24"
                y="205"
              >0</text>
              <polyline
                :points="targetLine"
                fill="none"
                stroke="#88a391"
                stroke-width="2"
                stroke-dasharray="6 5"
              />
              <polyline
                :points="scoreLine"
                fill="none"
                stroke="#456b5c"
                stroke-width="2.5"
              />
              <g
                v-for="point in points"
                :key="point.id"
              >
                <circle
                  :cx="point.x"
                  :cy="point.y"
                  r="5"
                  :class="point.tone"
                ><title>{{ point.dateLabel }} : {{ point.wordsCorrect }} mots/min · {{ point.label }}</title></circle>
                <text
                  :x="point.x"
                  :y="point.y - 12"
                  text-anchor="middle"
                >{{ point.wordsCorrect }}</text>
              </g>
              <text
                v-if="points.length"
                x="50"
                y="228"
              >{{ points[0].dateLabel }}</text>
              <text
                v-if="points.length > 1"
                x="650"
                y="228"
                text-anchor="end"
              >{{ points[points.length - 1].dateLabel }}</text>
            </svg>
            <figcaption>Trait plein : score en mots/min · pointillés : repère vert à la date de passation</figcaption>
          </figure>
          <div class="dictation-table-scroll">
            <table class="dictation-table">
              <thead><tr><th>Date / texte</th><th>Niveau</th><th>Score</th><th>Positionnement à cette date</th></tr></thead>
              <tbody>
                <tr
                  v-for="item in history"
                  :key="item.id"
                >
                  <th scope="row">
                    {{ item.dateLabel }} · {{ item.name }}
                  </th><td>{{ item.grade }}</td>
                  <td>{{ item.absent ? 'Absent' : `${item.wordsCorrect} mots/min` }}</td>
                  <td :title="item.legend">
                    <span
                      class="fluence-position"
                      :class="item.tone"
                    >{{ item.label }}</span><small>{{ item.legend }}</small>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </template>
    </section>

    <details class="evaluation-grid-card fluence-method">
      <summary>Comprendre les couleurs et les repères officiels</summary>
      <p>La saisie porte sur les mots correctement lus en 60 secondes : mots lus moins erreurs, sur un texte adapté au niveau. Ce score ne mesure pas à lui seul la compréhension ou l’expressivité.</p>
      <p>Le programme de français du cycle 3 vise en moyenne 110 mots/min en CM1, 120 en CM2 et 130 en 6e. À la rentrée, les évaluations nationales distinguent les seuils orange / vert suivants : CM1 70 / 90 ; CM2 90 / 110 ; 6e 90 / 120.</p>
      <p><strong>La progression dans l’année est une estimation de Carnet, pas un barème mensuel officiel.</strong> Les repères de rentrée sont conservés en septembre. Du 30 septembre au 30 juin, les deux seuils progressent de façon linéaire, arrondis à l’entier supérieur. En juin, orange / vert : CM1 90 / 110 ; CM2 90 / 120 ; 6e 110 / 130. Le seuil orange de juin reprend le positionnement de rentrée du niveau suivant. Les seuils de juin restent appliqués en juillet et août.</p>
      <p>Les couleurs utilisent la date de passation et le niveau enregistré avec chaque score. Elles ne changent pas avec la date du jour. Une correction de la date ou du niveau du résultat recalcule son positionnement. Ces repères restent à interpréter selon le texte utilisé et les besoins éducatifs de l’élève.</p>
      <p>
        Sources :
        <a
          href="https://www.education.gouv.fr/sites/default/files/programme-de-fran-ais-pour-le-cycle-3-439824.pdf"
          target="_blank"
          rel="noopener noreferrer"
        >Programme de français (BO du 17 avril 2025)</a> ·
        <a
          href="https://eduscol.education.gouv.fr/sites/default/files/document/26cm1guidedesscores-129823.pdf"
          target="_blank"
          rel="noopener noreferrer"
        >Guide CM1 2026</a> ·
        <a
          href="https://eduscol.education.gouv.fr/sites/default/files/document/26cm2guidedesscores-129826.pdf"
          target="_blank"
          rel="noopener noreferrer"
        >Guide CM2 2026</a> ·
        <a
          href="https://faq2d.depp.education.fr/portail-fluence"
          target="_blank"
          rel="noopener noreferrer"
        >Positionnement en 6e et 5e (DEPP)</a> ·
        <a
          href="https://eduscol.education.gouv.fr/media/101631/download?attachment="
          target="_blank"
          rel="noopener noreferrer"
        >Éduscol : travailler la fluence</a>
      </p>
    </details>
  </main>
</template>

<style scoped>
.fluence-workspace { gap: 20px; }
.fluence-legend { display: flex; flex-wrap: wrap; gap: 15px; font-size: 12px; color: #606a63; }
.fluence-legend span { display: flex; align-items: center; gap: 6px; }
.fluence-legend i { width: 9px; height: 9px; border-radius: 50%; }
.fluence-score { display: flex; width: 100%; min-width: 160px; min-height: 64px; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 8px; border: 1px solid transparent; border-radius: 8px; cursor: pointer; }
.fluence-score strong { font-size: 18px; }
.fluence-score small, .fluence-position { font-size: 11px; }
.fluence-score:hover, .fluence-score:focus-visible { border-color: #456b5c; outline-offset: 3px; }
.fluence-score.danger, .fluence-position.danger { background: #fce8e7; color: #992e30; }
.fluence-score.warning, .fluence-position.warning { background: #fff0d6; color: #80500a; }
.fluence-score.success, .fluence-position.success { background: #e4f2e8; color: #25643a; }
.fluence-score.empty { background: #f2f4f1; color: #78827b; }
.fluence-legend .danger { background: #c94d4d; }
.fluence-legend .warning { background: #dd911e; }
.fluence-legend .success { background: #3c9256; }
.fluence-chart .danger { fill: #c94d4d; }
.fluence-chart .warning { fill: #dd911e; }
.fluence-chart .success { fill: #3c9256; }
.fluence-thresholds { max-width: 245px; white-space: normal; font-size: 10px; line-height: 1.5; }
.text-button { color: #456b5c; background: transparent; border: 0; cursor: pointer; padding: 5px; font: inherit; }
.text-button.danger { color: #a54747; }
.fluence-progress, .fluence-method { padding: 20px 24px; }
.fluence-progress h2 { margin: 0 0 16px; font-size: 18px; }
.fluence-progress label { display: flex; align-items: center; gap: 12px; font-size: 13px; }
.fluence-progress select { padding: 8px 12px; border: 1px solid #d5dcd5; border-radius: 7px; background: white; font: inherit; }
.fluence-progress td small { display: block; margin-top: 6px; color: #657369; font-size: 10px; }
.fluence-position { display: inline-block; padding: 4px 8px; border-radius: 5px; }
.fluence-chart { margin: 20px auto; max-width: 800px; }
.fluence-chart svg { width: 100%; max-height: 280px; }
.fluence-chart text { font-size: 11px; fill: #58675e; }
.fluence-chart figcaption { text-align: center; font-size: 11px; color: #657369; }
.fluence-method { color: #58675e; font-size: 13px; line-height: 1.7; }
.fluence-method summary { cursor: pointer; color: #354d3e; font-weight: 600; }
.fluence-method a { color: #35654d; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
</style>
