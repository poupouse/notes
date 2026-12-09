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
const ceintures = compile('../src/domain/ceintures.ts');
const fluenceFeature = { createFluenceFeature: () => ({ controller: {}, snapshot: () => ({}) }) };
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
    './domain/ceintures': ceintures,
    './ui/fluence-controller': fluenceFeature,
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
  const draft = structuredClone(modalRequest.fields.find(field => field.kind === 'ceinture-levels').levels);
  draft[0].competencyId = 'missing';
  form.set('ceinture-levels', JSON.stringify(draft));
  modalRequest.save(form);
  assert.match(modalError, /n’existe plus/);
  assert.equal(state.ceintureCategories[0].levels[0].competencyId, undefined);
  draft[0].competencyId = 'tables';
  form.set('ceinture-levels', JSON.stringify(draft));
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

test('variable category sizes and colors preserve surviving achievements and evaluation grades', async () => {
  const white = { id: 'white', name: 'blanche', sortOrder: 0, competencyId: 'tables' };
  const yellow = { id: 'yellow', name: 'jaune', sortOrder: 1 };
  const state = {
    subjects: [{ id: 'maths', name: 'Mathématiques' }], groups: [],
    competencies: [{ id: 'tables', subjectId: 'maths', name: 'Tables', nationalEducationNumber: 'C1' }],
    students: [{ id: 'Alice', firstName: 'Alice', manualNotes: [], dictationLevel: 1 }],
    competencyStatuses: [{ studentId: 'Alice', competencyId: 'tables', status: CompetencyStatus.Validated, updatedAt: '2026-01-01' }],
    dictations: [], dictationResults: [], automatismes: [], automatismeScores: [],
    ceintureCategories: [
      { id: 'tables', name: 'Tables', createdAt: '2026-01-01', levels: [white, yellow] },
      { id: 'pose', name: 'Calcul posé', createdAt: '2026-01-02', levels: [{ id: 'pose-white', name: 'blanche', sortOrder: 0 }] },
    ],
    ceintureAchievements: [
      { studentId: 'Alice', categoryId: 'tables', levelId: 'white', updatedAt: '2026-01-01' },
      { studentId: 'Alice', categoryId: 'tables', levelId: 'yellow', updatedAt: '2026-01-01' },
      { studentId: 'Alice', categoryId: 'pose', levelId: 'pose-white', updatedAt: '2026-01-01' },
    ],
  };
  let request;
  let snapshot;
  let error;
  const { startApp } = compile('../src/app-ui.ts', {
    './domain': domain, './domain/ceintures': ceintures,
    './ui/fluence-controller': fluenceFeature,
    './app-state': { loadAppState: async () => state, saveAppState: async () => {} },
    './student-report': {},
    'ag-grid-community': { ModuleRegistry: { registerModules() {} }, themeQuartz: { withParams() {} } },
  });
  const noop = () => {};
  const controller = await startApp({
    modal: { open: next => { request = next; }, close: noop, setError: message => { error = message; } },
    onShellChange: noop, onCompetenciesChange: noop, onDictationsChange: noop,
    onEvaluationsChange: noop, onStudentsChange: noop, onCeinturesChange: next => { snapshot = next; },
  });
  controller.navigate('ceintures');
  assert.deepEqual(snapshot.categories[0].levels.map(level => level.color), ['#ffffff', '#f8dc58']);
  const originalMarks = structuredClone(state.competencyStatuses);
  const otherCategory = structuredClone(state.ceintureCategories[1]);
  controller.ceintures.edit('tables');
  const field = request.fields.find(field => field.kind === 'ceinture-levels');
  assert.equal(field.achievementCounts.white, 1);
  const draft = [
    { ...field.levels[1], name: 'jaune doré', color: '#ABC123' },
    { id: 'draft-new', name: 'cuivre', color: '#ab673d' },
  ];
  const form = new FormData();
  form.set('name', 'Tables');
  form.set('ceinture-levels', '[]');
  request.save(form);
  assert.match(error, /au moins une/);
  assert.equal(state.ceintureCategories[0].levels.length, 2);
  form.set('ceinture-levels', JSON.stringify(draft));
  request.save(form);
  assert.deepEqual(state.ceintureCategories[1], otherCategory);
  assert.equal(state.ceintureCategories[0].levels[0].id, 'yellow');
  assert.equal(state.ceintureCategories[0].levels[0].color, '#abc123');
  assert.notEqual(state.ceintureCategories[0].levels[1].id, 'draft-new');
  assert.deepEqual(state.competencyStatuses, originalMarks);
  assert.deepEqual(state.ceintureAchievements.map(item => item.levelId), ['yellow', 'pose-white']);
  controller.ceintures.edit('tables');
  form.set('ceinture-levels', JSON.stringify([state.ceintureCategories[0].levels[0]]));
  request.save(form);
  assert.deepEqual(snapshot.categories.map(item => item.levels.length), [1, 1]);
  assert.equal(snapshot.categories[0].levels[0].color, '#abc123');
  assert.equal(snapshot.categories[0].levels[0].id, 'yellow');
  controller.destroy();
});

test('belt drafts reject invalid colors, empty names, duplicate IDs and malformed input', () => {
  const valid = { id: 'old', name: 'blanche', color: '#ffffff' };
  for (const raw of ['not-json', '{}', '[]', '[null]', JSON.stringify([{...valid, color:'red'}]),
    JSON.stringify([{...valid, name:'  '}]), JSON.stringify([valid, valid])]) {
    assert.throws(() => ceintures.parseCeintureLevels(raw, [], () => 'new'));
  }
  const previous = [{ ...valid, sortOrder: 0, competencyId: 'tables' }];
  const result = ceintures.parseCeintureLevels(JSON.stringify([{ ...previous[0], color:'#123ABC' }]), previous, () => 'new');
  assert.equal(result[0].id, 'old');
  assert.equal(result[0].color, '#123abc');
  assert.equal(result[0].competencyId, 'tables');
  assert.equal(previous[0].color, '#ffffff');
});
