const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

const compile = (relative, dependencies = {}) => {
  const filename = path.resolve(__dirname, relative);
  const loaded = new Module(filename, module);
  loaded.require = (name) => name in dependencies ? dependencies[name] : require(name);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText, filename);
  return loaded.exports;
};
const domain = compile('../src/domain/fluence.ts');
const { createFluenceFeature } = compile('../src/ui/fluence-controller.ts', { '../domain/fluence': domain });
const { SqliteEventStore } = compile('../src/sqlite-event-store.ts');

test('September and June match official anchors, boundaries are inclusive, and summer is clamped', () => {
  for (const [grade, start, end] of [
    ['CM1', [70, 90], [90, 110]], ['CM2', [90, 110], [90, 120]], ['6e', [90, 120], [110, 130]],
  ]) {
    for (const day of ['2026-09-01', '2026-09-30']) assert.deepEqual(domain.fluenceThresholds(grade, day), { orange: start[0], green: start[1] });
    for (const day of ['2027-06-30', '2027-07-14', '2027-08-31']) assert.deepEqual(domain.fluenceThresholds(grade, day), { orange: end[0], green: end[1] });
    for (const day of ['2026-09-01', '2026-12-09', '2027-02-28', '2027-06-30']) {
      const { orange, green } = domain.fluenceThresholds(grade, day);
      assert.equal(domain.fluenceTone(orange - 1, grade, day), 'danger');
      assert.equal(domain.fluenceTone(orange, grade, day), 'warning');
      assert.equal(domain.fluenceTone(green - 1, grade, day), 'warning');
      assert.equal(domain.fluenceTone(green, grade, day), 'success');
    }
  }
  assert.deepEqual(domain.fluenceThresholds('CM1', '2027-09-01'), { orange: 70, green: 90 });
});

test('date progression is monotonic, supports leap years and rejects malformed dates', () => {
  for (const grade of domain.FLUENCE_GRADES) {
    let previous = { orange: 0, green: 0 };
    for (let timestamp = Date.UTC(2027, 8, 1); timestamp <= Date.UTC(2028, 7, 31); timestamp += 86400000) {
      const next = domain.fluenceThresholds(grade, new Date(timestamp).toISOString().slice(0, 10));
      assert.ok(next.orange >= previous.orange && next.green >= previous.green);
      previous = next;
    }
  }
  assert.equal(domain.isReadingDate('2028-02-29'), true);
  for (const date of ['2027-02-29', '2026-04-31', '2026-13-01', '2026-01-00', '2026-1-2', '']) {
    assert.equal(domain.isReadingDate(date), false);
    assert.throws(() => domain.fluenceThresholds('CM1', date));
  }
  assert.equal(domain.localReadingDate({ getFullYear: () => 2026, getMonth: () => 11, getDate: () => 9 }), '2026-12-09');
});

const makeState = () => ({
  subjects: [{ id: 'fr', name: 'Français' }], groups: [], competencies: [],
  students: ['Alice', 'Emma'].map(firstName => ({ id: firstName, firstName, manualNotes: [] })),
  competencyStatuses: [{ studentId: 'Alice', competencyId: 'existing', status: 'validated', updatedAt: '2026-09-01' }],
  dictations: [], dictationResults: [], ceintureCategories: [], ceintureAchievements: [],
  automatismes: [], automatismeScores: [], fluenceSessions: [], fluenceResults: [],
});

test('navigation and score edits publish fresh fluence snapshots to the Vue page', async () => {
  const state = makeState();
  let request, snapshot;
  const noop = () => {};
  const { startApp } = compile('../src/app-ui.ts', {
    './domain': compile('../src/domain/models.ts'),
    './domain/ceintures': compile('../src/domain/ceintures.ts'),
    './ui/fluence-controller': { createFluenceFeature },
    './app-state': { loadAppState: async () => state, saveAppState: async () => {} },
    './student-report': {},
    'ag-grid-community': { ModuleRegistry: { registerModules() {} }, themeQuartz: { withParams() {} } },
  });
  const controller = await startApp({
    modal: { open: next => { request = next; }, close: noop, setError: message => { throw new Error(message); } },
    onShellChange: noop, onCompetenciesChange: noop, onDictationsChange: noop,
    onEvaluationsChange: noop, onStudentsChange: noop, onCeinturesChange: noop,
    onFluenceChange: next => { snapshot = next; },
  });
  controller.navigate('fluence');
  assert.ok(snapshot);
  assert.equal(snapshot.sessions.length, 0);
  controller.fluence.create();
  const form = new FormData();
  Object.entries({ name: 'Lecture', date: '2026-09-15', grade: 'CM1' }).forEach(([key, value]) => form.set(key, value));
  request.save(form);
  assert.equal(snapshot.sessions.length, 1);
  controller.navigate('students');
  assert.equal(snapshot, undefined);
  controller.navigate('fluence');
  assert.equal(snapshot.sessions.length, 1);
  controller.destroy();
});

test('scores validate input, preserve grades/history, support mixed classes, absence and clearing', () => {
  const state = makeState();
  const originalMarks = structuredClone(state.competencyStatuses);
  let request, error, saves = 0;
  const feature = createFluenceFeature(state, {
    open(next) { request = next; error = ''; }, close() {}, setError(next) { error = next; },
  }, () => { saves++; });
  const save = values => { const data = new FormData(); Object.entries(values).forEach(([key, value]) => data.set(key, value)); request.save(data); };
  feature.controller.create();
  save({ name: 'Texte A', date: '2026-02-30', grade: 'CM1' });
  assert.match(error, /date/);
  save({ name: 'Texte A', date: '2026-09-15', grade: '' });
  assert.match(error, /niveau/);
  save({ name: 'Texte A', date: '2026-09-15', grade: 'CM1' });
  const id = state.fluenceSessions[0].id;
  feature.controller.editScore('Alice', id);
  for (const invalid of ['-1', '1.5', 'Infinity']) {
    save({ grade: 'CM1', wordsCorrect: invalid }); assert.match(error, /entier/);
  }
  save({ grade: 'CM1', wordsCorrect: '0' });
  assert.equal(feature.snapshot().cells[0].wordsCorrect, 0);
  assert.equal(feature.snapshot().cells[0].tone, 'danger');
  feature.controller.editScore('Alice', id);
  save({ grade: 'CM1', wordsCorrect: '90' });
  assert.equal(feature.snapshot().cells[0].tone, 'success');
  feature.controller.editScore('Emma', id);
  save({ grade: 'CM2', wordsCorrect: '90' });
  assert.equal(feature.snapshot().cells.find(cell => cell.studentId === 'Emma').tone, 'warning');
  feature.controller.edit(id);
  save({ name: 'Texte A', date: '2027-06-30', grade: '6e' });
  assert.equal(state.fluenceResults[0].grade, 'CM1');
  assert.equal(feature.snapshot().cells.find(cell => cell.studentId === 'Alice').tone, 'warning');
  assert.deepEqual(state.competencyStatuses, originalMarks);
  feature.controller.editScore('Emma', id);
  save({ grade: 'CM2', wordsCorrect: 'nonsense', absent: 'on' });
  assert.equal(feature.snapshot().cells.find(cell => cell.studentId === 'Emma').tone, undefined);
  assert.equal(state.fluenceResults.find(cell => cell.studentId === 'Emma').wordsCorrect, undefined);
  feature.controller.editScore('Emma', id);
  save({ grade: 'CM2', wordsCorrect: '' });
  assert.equal(state.fluenceResults.length, 1);
  const restored = createFluenceFeature(structuredClone(state), {}, () => {});
  assert.deepEqual(restored.snapshot().cells, feature.snapshot().cells);
  feature.controller.remove(id); request.save(new FormData());
  assert.deepEqual(state.fluenceResults, []);
  assert.deepEqual(state.fluenceSessions, []);
  assert.ok(saves > 0);
});

test('migration preserves the preceding event log; scores survive reopen, edits and tombstones', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'carnet-fluence-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const filename = path.join(directory, 'fixture.sqlite');
  const old = new DatabaseSync(filename);
  old.exec(`CREATE TABLE events (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT, stream_type TEXT NOT NULL CHECK (stream_type IN
    ('subject','group','competency','student','assessment','dictation','dictation-result','ceinture-category','ceinture-achievement','automatismes','automatisme-score')),
    stream_key TEXT NOT NULL, event_type TEXT NOT NULL, payload TEXT, occurred_at TEXT NOT NULL);
    CREATE VIEW current_events AS SELECT * FROM events;
    CREATE VIEW current_assessments AS SELECT * FROM current_events;
    CREATE VIEW current_dictations AS SELECT * FROM current_events;`);
  const insert = old.prepare('INSERT INTO events(stream_type,stream_key,event_type,payload,occurred_at) VALUES(?,?,?,?,?)');
  insert.run('student', 'Alice', 'upsert', JSON.stringify(makeState().students[0]), '2026-09-01');
  insert.run('assessment', 'cell', 'upsert', JSON.stringify(makeState().competencyStatuses[0]), '2026-09-01');
  insert.run('automatismes', 'auto', 'upsert', JSON.stringify({ id: 'auto', name: 'Conserver', maxScore: 20, month: '2026-09', createdAt: '2026-09-01' }), '2026-09-01');
  const original = old.prepare('SELECT * FROM events ORDER BY sequence').all(); old.close();
  let store = new SqliteEventStore(filename);
  const state = store.loadSnapshot();
  state.fluenceSessions.push({ id: 'reading', name: 'Lecture', date: '2026-12-09', defaultGrade: 'CM1', createdAt: '2026-12-09' });
  state.fluenceResults.push({ studentId: 'Alice', sessionId: 'reading', grade: 'CM1', wordsCorrect: 95, updatedAt: '2026-12-09' });
  store.replaceSnapshot(state); store.close();
  store = new SqliteEventStore(filename);
  assert.deepEqual(store.loadSnapshot(), state);
  state.fluenceResults[0].wordsCorrect = 110;
  store.replaceSnapshot(state); store.close();
  store = new SqliteEventStore(filename);
  assert.equal(store.loadSnapshot().fluenceResults[0].wordsCorrect, 110);
  state.fluenceResults = []; state.fluenceSessions = [];
  store.replaceSnapshot(state); store.close();
  store = new SqliteEventStore(filename);
  assert.deepEqual(store.loadSnapshot(), state); store.close();
  const inspect = new DatabaseSync(filename);
  assert.deepEqual(inspect.prepare('SELECT * FROM events WHERE sequence <= 3 ORDER BY sequence').all(), original);
  assert.equal(inspect.prepare("SELECT COUNT(*) AS count FROM events WHERE event_type='tombstone'").get().count, 2);
  inspect.close();
});
