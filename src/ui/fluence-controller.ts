import type { AppState } from '../app-state';
import {
  FLUENCE_GRADES, FLUENCE_LABELS, fluenceLegend, fluenceThresholds, fluenceTone,
  isFluenceGrade, isReadingDate, localReadingDate,
} from '../domain/fluence';
import type { AppModalBridge } from './app-modal';
import type { FluencePageController, FluencePageSnapshot } from './fluence-page';

export const createFluenceFeature = (state: AppState, modal: AppModalBridge, persist: () => void, render = persist): {
  controller: FluencePageController;
  snapshot: () => FluencePageSnapshot;
} => {
  let search = '';
  let selectedStudentId = '';
  const gradeOptions = FLUENCE_GRADES.map((grade) => ({ value: grade, label: grade }));
  const sessionModal = (id?: string): void => {
    const session = state.fluenceSessions.find((item) => item.id === id);
    modal.open({
      eyebrow: 'Évaluation / Fluence', title: session ? 'Modifier la passation' : 'Nouvelle passation de fluence',
      fields: [
        { kind: 'input', name: 'name', label: 'Texte ou nom de la passation', value: session?.name ?? '', required: true, placeholder: 'Ex. Lecture de décembre' },
        { kind: 'input', name: 'date', label: 'Date de passation', inputType: 'date', value: session?.date ?? localReadingDate(), required: true,
          help: 'Les couleurs utilisent cette date. La modifier recalcule les repères des résultats de cette passation.' },
        { kind: 'select', name: 'grade', label: 'Niveau par défaut', value: session?.defaultGrade ?? '',
          options: [{ value: '', label: 'Choisir le niveau' }, ...gradeOptions], help: 'CM1, CM2 ou 6e. Vous pourrez choisir un autre niveau pour chaque élève.' },
      ], submit: session ? 'Enregistrer' : 'Créer la passation',
      save(data) {
        const name = String(data.get('name') ?? '').trim();
        const date = String(data.get('date') ?? '');
        const grade = String(data.get('grade') ?? '');
        if (!name) return modal.setError('Indiquez le texte ou le nom de la passation.');
        if (!isReadingDate(date)) return modal.setError('Choisissez une date de passation valide.');
        if (!isFluenceGrade(grade)) return modal.setError('Choisissez le niveau de la classe.');
        if (session) Object.assign(session, { name, date, defaultGrade: grade });
        else state.fluenceSessions.push({ id: crypto.randomUUID(), name, date, defaultGrade: grade, createdAt: new Date().toISOString() });
        modal.close(); persist();
      },
    });
  };

  const controller: FluencePageController = {
    // These callbacks update the interface without creating storage events.
    setSearch(value) { search = value; render(); },
    selectStudent(id) { selectedStudentId = id; render(); },
    create: () => sessionModal(), edit: sessionModal,
    remove(id) {
      modal.open({
        eyebrow: 'Fluence', title: 'Supprimer cette passation ?', submit: 'Supprimer', destructive: true,
        fields: [{ kind: 'message', className: 'confirmation-message', text: 'Les scores de cette passation seront également supprimés.' }],
        save() {
          state.fluenceSessions = state.fluenceSessions.filter((session) => session.id !== id);
          state.fluenceResults = state.fluenceResults.filter((result) => result.sessionId !== id);
          modal.close(); persist();
        },
      });
    },
    editScore(studentId, sessionId) {
      const student = state.students.find((item) => item.id === studentId);
      const session = state.fluenceSessions.find((item) => item.id === sessionId);
      if (!student || !session) return;
      const existing = state.fluenceResults.find((item) => item.studentId === studentId && item.sessionId === sessionId);
      modal.open({
        eyebrow: `${student.firstName} · ${session.name} · ${session.date}`, title: 'Score de fluence', submit: 'Enregistrer',
        fields: [
          { kind: 'select', name: 'grade', label: 'Niveau de l’élève à cette date', value: existing?.grade ?? session.defaultGrade, options: gradeOptions,
            help: 'Le niveau est conservé avec ce résultat, même si les niveaux de la classe changent ensuite.' },
          { kind: 'input', inputType: 'number', name: 'wordsCorrect', label: 'Mots correctement lus en une minute', min: 0, step: 1,
            value: existing?.wordsCorrect ?? '', disabledWhenChecked: 'absent', help: 'Score = mots lus en 60 secondes − erreurs. Laissez vide pour effacer le résultat. Zéro est un score valide.' },
          { kind: 'checkbox', name: 'absent', label: 'Élève absent', checked: existing?.absent ?? false },
        ],
        save(data) {
          const grade = String(data.get('grade') ?? '');
          const raw = String(data.get('wordsCorrect') ?? '').trim();
          const absent = data.get('absent') === 'on';
          if (!isFluenceGrade(grade)) return modal.setError('Choisissez le niveau de l’élève.');
          const wordsCorrect = absent || raw === '' ? undefined : Number(raw);
          if (wordsCorrect !== undefined && (!Number.isSafeInteger(wordsCorrect) || wordsCorrect < 0)) {
            return modal.setError('Saisissez un nombre entier positif ou nul.');
          }
          state.fluenceResults = state.fluenceResults.filter((item) => item.studentId !== studentId || item.sessionId !== sessionId);
          if (absent || wordsCorrect !== undefined) state.fluenceResults.push({ studentId, sessionId, grade, wordsCorrect, absent, updatedAt: new Date().toISOString() });
          modal.close(); persist();
        },
      });
    },
  };

  return { controller, snapshot() {
    const allStudents = state.students.map(({ id, firstName }) => ({ id, firstName }))
      .sort((a, b) => a.firstName.localeCompare(b.firstName, 'fr'));
    const sessions = [...state.fluenceSessions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    return {
      search, selectedStudentId, allStudents,
      students: allStudents.filter((student) => student.firstName.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))),
      sessions: sessions.map((session) => ({ ...session,
        dateLabel: new Date(`${session.date}T12:00:00`).toLocaleDateString('fr-FR'), legend: fluenceLegend(session.defaultGrade, session.date),
      })),
      cells: state.fluenceResults.flatMap((result) => {
        const session = sessions.find((item) => item.id === result.sessionId);
        if (!session) return [];
        const tone = result.wordsCorrect === undefined || result.absent ? undefined : fluenceTone(result.wordsCorrect, result.grade, session.date);
        return [{ ...result, tone, label: result.absent ? 'Absent' : tone ? FLUENCE_LABELS[tone] : 'Non renseigné',
          legend: fluenceLegend(result.grade, session.date), green: fluenceThresholds(result.grade, session.date).green }];
      }),
    };
  } };
};
