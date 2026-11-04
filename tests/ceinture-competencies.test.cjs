const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const ts = require('typescript');

const compile = (relativePath, dependencies = {}) => {
  const sourcePath = path.resolve(__dirname, relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText;
  const loaded = new Module(sourcePath, module);
  loaded.require = (name) => {
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  };
  loaded._compile(compiled, sourcePath);
  return loaded.exports;
};

const domain = compile('../src/domain/models.ts');
const { CompetencyStatus } = domain;

test('belt links validate only the correct student and competency, without downgrading 1+', async () => {
  const state = {
    subjects: [{ id: 'maths', name: 'Mathématiques' }],
    groups: [],
    competencies: [
      { id: 'tables', subjectId: 'maths', name: 'Tables', nationalEducationNumber: 'C1' },
      { id: 'addition', subjectId: 'maths', name: 'Addition', nationalEducationNumber: 'C2' },
    ],
    students: ['Alice', 'Emma'].map((firstName) => ({ id: firstName, firstName, dictationLevel: 1, manualNotes: [] })),
    competencyStatuses: [{ studentId: 'Alice', competencyId: 'tables', status: CompetencyStatus.Failed, updatedAt: '2026-01-01' }],
    dictations: [], dictationResults: [],
    ceintureCategories: [{ id: 'calcul', name: 'Calcul', createdAt: '2026-01-01', levels: [
      { id: 'white', name: 'blanche', sortOrder: 0 },
      { id: 'yellow', name: 'jaune', sortOrder: 1 },
    ] }],
    ceintureAchievements: [],
  };
  const saves = [];
  let modalRequest;
  let modalError;
  let snapshot;
  const { startApp } = compile('../src/app-ui.ts', {
    './domain': domain,
    './app-state': { loadAppState: async () => state, saveAppState: async (next) => saves.push(structuredClone(next)) },
    './student-report': {},
    'ag-grid-community': { ModuleRegistry: { registerModules() {} }, themeQuartz: { withParams() {} } },
  });
  const noop = () => {};
  const controller = await startApp({
    modal: { open: (request) => { modalRequest = request; }, close: noop, setError: (message) => { modalError = message; } },
    onShellChange: noop, onCompetenciesChange: noop, onDictationsChange: noop,
    onEvaluationsChange: noop, onStudentsChange: noop, onCeinturesChange: (next) => { snapshot = next; },
  });
  controller.navigate('ceintures');
  controller.ceintures.edit('calcul');
  const form = new FormData();
  form.set('name', 'Calcul');
  form.set('level-white', 'blanche');
  form.set('level-yellow', 'jaune');
  form.set('competency-white', 'missing');
  modalRequest.save(form);
  assert.match(modalError, /n’existe plus/);
  assert.equal(state.ceintureCategories[0].levels[0].competencyId, undefined);
  form.set('competency-white', 'tables');
  modalRequest.save(form);
  assert.equal(snapshot.categories[0].levels[0].competencyCode, 'C1');
  assert.equal(snapshot.categories[0].levels[1].competencyLabel, undefined);
  assert.equal(state.competencyStatuses[0].status, CompetencyStatus.Failed);

  controller.ceintures.toggleAchievement('Alice', 'white');
  assert.equal(state.competencyStatuses[0].status, CompetencyStatus.Validated);
  assert.equal(state.competencyStatuses.length, 1);
  const saved = saves[saves.length - 1];
  assert.equal(saved.ceintureAchievements.length, 1);
  assert.equal(saved.competencyStatuses[0].status, CompetencyStatus.Validated);
  assert.equal(saved.ceintureCategories[0].levels[0].competencyId, 'tables');
  controller.ceintures.toggleAchievement('Alice', 'white');
  assert.equal(state.ceintureAchievements.length, 0);
  assert.equal(state.competencyStatuses[0].status, CompetencyStatus.Validated);
  controller.ceintures.toggleAchievement('Emma', 'yellow');
  assert.equal(state.competencyStatuses.length, 1);
  controller.ceintures.toggleAchievement('Emma', 'white');
  assert.equal(state.competencyStatuses.find((item) => item.studentId === 'Emma').status, CompetencyStatus.Validated);
  state.competencyStatuses[0].status = CompetencyStatus.ValidatedPlus;
  controller.ceintures.toggleAchievement('Alice', 'white');
  assert.equal(state.competencyStatuses[0].status, CompetencyStatus.ValidatedPlus);
  const saveCount = saves.length;
  controller.ceintures.toggleAchievement('missing-student', 'white');
  controller.ceintures.toggleAchievement('Alice', 'missing-level');
  assert.equal(saves.length, saveCount);
  controller.competencies.removeCompetency('tables');
  modalRequest.save(new FormData());
  assert.equal(state.ceintureCategories[0].levels[0].competencyId, undefined);
  controller.destroy();
});
