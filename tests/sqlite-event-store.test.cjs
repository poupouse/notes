const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const ts = require('typescript');

const sourcePath = path.resolve(__dirname, '../src/sqlite-event-store.ts');
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
}).outputText;
const storeModule = new Module(sourcePath, module);
storeModule._compile(compiled, sourcePath);
const { SqliteEventStore } = storeModule.exports;
const canonicalState = state => ({ ...state, ceintureCategories: state.ceintureCategories.slice().sort((a, b) => a.id.localeCompare(b.id)) });

for (const interrupted of [false, true]) {
  test(`migration preserves history and belt results (interrupted: ${interrupted})`, (t) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'carnet-migration-test-'));
    const databasePath = path.join(directory, 'fixture.sqlite');
    t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
    const legacy = new DatabaseSync(databasePath);
    legacy.exec(`
      CREATE TABLE events (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        stream_type TEXT NOT NULL CHECK (stream_type IN
          ('subject','group','competency','student','assessment','dictation','dictation-result')),
        stream_key TEXT NOT NULL, event_type TEXT NOT NULL, payload TEXT, occurred_at TEXT NOT NULL
      );
      CREATE VIEW current_events AS SELECT * FROM events;
      CREATE VIEW current_assessments AS SELECT * FROM current_events WHERE stream_type = 'assessment';
      CREATE VIEW current_dictations AS SELECT * FROM current_events WHERE stream_type = 'dictation';
    `);
    const insert = legacy.prepare('INSERT INTO events (stream_type,stream_key,event_type,payload,occurred_at) VALUES (?,?,?,?,?)');
    insert.run('student', 'student-1', 'upsert', JSON.stringify({ id: 'student-1', firstName: 'Avant', manualNotes: [] }), '2026-01-01');
    insert.run('student', 'student-1', 'upsert', JSON.stringify({ id: 'student-1', firstName: 'Après', manualNotes: [] }), '2026-01-02');
    insert.run('dictation', 'removed', 'tombstone', null, '2026-01-03');
    const history = legacy.prepare('SELECT * FROM events ORDER BY sequence').all();
    if (interrupted) legacy.exec('DROP VIEW current_assessments; DROP VIEW current_events;');
    legacy.close();

    let store = new SqliteEventStore(databasePath);
    const state = store.loadSnapshot();
    assert.equal(state.students[0].firstName, 'Après');
    assert.deepEqual(state.dictations, []);
    state.competencies.push({ id: 'tables', subjectId: 'maths', name: 'Tables', nationalEducationNumber: 'C1' });
    state.ceintureCategories.push({ id: 'belt', name: 'Calcul', levels: [
      { id: 'white', name: 'blanche', color: '#ffffff', sortOrder: 0, competencyId: 'tables' },
      { id: 'blue', name: 'bleue', color: '#1122ff', sortOrder: 1 },
    ], createdAt: '2026-01-04' });
    state.ceintureCategories.push({ id: 'other', name: 'Tables', levels: [{ id: 'gold', name: 'or', color: '#d6b43c', sortOrder: 0 }], createdAt: '2026-01-04' });
    state.ceintureAchievements.push({ studentId: 'student-1', categoryId: 'belt', levelId: 'white', updatedAt: '2026-01-04' });
    state.competencyStatuses.push({ studentId: 'student-1', competencyId: 'tables', status: 'validated', updatedAt: '2026-01-04' });
    store.replaceSnapshot(state);
    store.close();
    store = new SqliteEventStore(databasePath);
    assert.deepEqual(canonicalState(store.loadSnapshot()), canonicalState(state));
    state.ceintureCategories[0].levels.pop();
    state.ceintureCategories[0].levels[0].color = '#abcdef';
    store.replaceSnapshot(state);
    store.close();
    store = new SqliteEventStore(databasePath);
    assert.deepEqual(canonicalState(store.loadSnapshot()), canonicalState(state));
    state.ceintureAchievements = [];
    store.replaceSnapshot(state);
    store.close();
    store = new SqliteEventStore(databasePath);
    assert.deepEqual(store.loadSnapshot().ceintureAchievements, []);
    store.close();
    const verify = new DatabaseSync(databasePath);
    assert.deepEqual(verify.prepare('SELECT * FROM events ORDER BY sequence LIMIT 3').all(), history);
    assert.equal(verify.prepare("SELECT count(*) AS n FROM events WHERE stream_type = 'ceinture-achievement' AND event_type = 'tombstone'").get().n, 1);
    verify.close();
  });
}
