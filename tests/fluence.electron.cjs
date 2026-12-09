// Run with the development Electron binary, an isolated profile, and a production app directory/asar.
// electron tests/fluence.electron.cjs <write|read> <profile> <app-directory-or-asar> <log>
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const [phase, profile, application, log] = process.argv.slice(-4);
const trace = message => fs.appendFileSync(log + '.trace', message + '\n');
trace('starting');
app.setPath('userData', path.resolve(profile));
const ready = new Promise(resolve => app.once('browser-window-created', (_event, window) => {
  trace('window created');
  window.webContents.setBackgroundThrottling(false);
  window.setSize(1440, 1100);
  window.hide();
  window.webContents.on('did-fail-load', (_event, code, message) => trace(`load failed ${code}: ${message}`));
  window.webContents.once('did-finish-load', () => { trace('loaded'); resolve(window); });
}));
require(path.resolve(application, '.vite/build/main.js'));
const timeout = setTimeout(() => { fs.writeFileSync(log, 'FAIL: timeout'); app.exit(1); }, 60000);

async function verify() {
  const window = await ready;
  trace('testing');
  await window.webContents.executeJavaScript(`(async () => {
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const find = async (selector, text) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const element = [...document.querySelectorAll(selector)].find(item => !text || item.textContent.includes(text));
        if (element) return element;
        await wait(50);
      }
      throw new Error('Missing: ' + selector + ' ' + (text ?? ''));
    };
    const set = async (name, value) => {
      const field = await find('[name="' + name + '"]');
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      return field;
    };
    const save = async () => {
      (await find('form.modal-card button[type=submit]')).click();
      for (let attempt = 0; document.querySelector('form.modal-card') && attempt < 60; attempt++) await wait(50);
      check(!document.querySelector('form.modal-card'), 'Form did not save: ' + document.body.textContent);
    };
    await find('.page-header h1', 'Compétences');
    const original = await window.storage.loadSnapshot();
    (await find('button.nav-item', 'Fluence')).click();
    await find('.page-header h1', 'Fluence');
    if (${JSON.stringify(phase)} === 'write') {
      (await find('button.primary-button', 'Nouvelle passation')).click();
      const now = new Date();
      const today = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
      check((await find('[name=date]')).value === today, 'Incorrect default local date');
      await set('name', 'Lecture de septembre'); await set('date', '2026-09-15'); await set('grade', 'CM1'); await save();
      await find('.fluence-score');
      for (const [index, score] of [60, 80, 100, null, 0].entries()) {
        document.querySelectorAll('.fluence-score')[index].click();
        await find('form.modal-card');
        if (score === null) {
          (await find('input[name=absent]')).click(); await wait(50);
          check((await find('[name=wordsCorrect]')).disabled, 'Absence did not disable score');
        } else await set('wordsCorrect', String(score));
        await save();
      }
      (await find('button.primary-button', 'Nouvelle passation')).click();
      await set('name', 'Lecture de juin'); await set('date', '2027-06-30'); await set('grade', 'CM1'); await save();
      await wait(100);
      document.querySelectorAll('tbody tr')[0].querySelectorAll('.fluence-score')[1].click();
      await set('wordsCorrect', '100'); await save();
    }
    await find('.fluence-score.danger', '60');
    await find('.fluence-score.warning', '80');
    await find('.fluence-score.success', '100');
    check([...document.querySelectorAll('.fluence-score.warning')].some(item => item.textContent.includes('100')), 'Date did not change thresholds');
    check([...document.querySelectorAll('.fluence-score.empty')].some(item => item.textContent.includes('Absent')), 'Absence missing');
    check([...document.querySelectorAll('.fluence-score.danger strong')].some(item => item.textContent === '0'), 'Zero mistaken for missing');
    document.querySelector('tbody th button').click();
    await find('.fluence-chart circle');
    check(document.querySelectorAll('.fluence-chart circle').length === 2, 'History chart missing readings');
    const selected = document.querySelector('.fluence-progress select');
    check(Boolean(selected.value), 'Student history not selected');
    const snapshot = await window.storage.loadSnapshot();
    check(snapshot.fluenceSessions.length === 2 && snapshot.fluenceResults.length === 6, 'Saved reading counts incorrect');
    for (const name of ['subjects','groups','competencies','students','competencyStatuses','dictations','dictationResults','ceintureCategories','ceintureAchievements','automatismes','automatismeScores']) {
      check(JSON.stringify(snapshot[name]) === JSON.stringify(original[name]), 'Existing data changed: ' + name);
    }
    const absent = snapshot.fluenceResults.find(item => item.absent);
    check(absent && absent.wordsCorrect === undefined, 'Absence persisted as score');
  })()`);
  const image = await window.webContents.capturePage();
  fs.writeFileSync(log + '.png', image.toPNG());
  fs.writeFileSync(log, `OK ${phase}: score entry, colors, date, absence, zero, chart and protected data\n`);
  clearTimeout(timeout);
  app.quit();
}
verify().catch(error => { fs.writeFileSync(log, error.stack); clearTimeout(timeout); app.exit(1); });
