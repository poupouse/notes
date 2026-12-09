/**
 * Identifiers are strings so the storage layer can later use UUIDs, database
 * identifiers or imported identifiers without changing the domain model.
 */
export type StudentId = string;
export type SubjectId = string;
export type CompetencyGroupId = string;
export type CompetencyId = string;
export type AssessmentId = string;
export type CompetencyEvaluationId = string;
export type ManualNoteId = string;
export type DictationId = string;
export type DictationLevel = 1 | 2 | 3;
export type CeintureCategoryId = string;
export type CeintureLevelId = string;
export type FluenceGrade = 'CM1' | 'CM2' | '6e';

export interface FluenceSession {
  id: string;
  name: string;
  /** Local calendar date of the reading, not the date of data entry. */
  date: string;
  defaultGrade: FluenceGrade;
  createdAt: IsoDateTime;
}

export interface StudentFluenceResult {
  studentId: StudentId;
  sessionId: string;
  /** Grade at the time of this reading; never inferred from today's grade. */
  grade: FluenceGrade;
  wordsCorrect?: number;
  absent?: boolean;
  updatedAt: IsoDateTime;
}

/** ISO-8601 date and time, for example: 2026-08-19T14:30:00.000Z. */
export type IsoDateTime = string;

export interface ManualNote {
  id: ManualNoteId;
  text: string;
  createdAt: IsoDateTime;
  updatedAt?: IsoDateTime;
}

export interface Student {
  id: StudentId;
  firstName: string;
  manualNotes: ManualNote[];

  /** Default level copied into each newly created dictation. */
  dictationLevel?: DictationLevel;
}

export interface Subject {
  id: SubjectId;
  name: string;
}

/**
 * A group belongs to one subject and provides an optional way to organise
 * related competencies inside that subject.
 */
export interface CompetencyGroup {
  id: CompetencyGroupId;
  subjectId: SubjectId;
  parentGroupId?: CompetencyGroupId;
  name: string;
}

export interface Competency {
  id: CompetencyId;
  subjectId: SubjectId;
  groupId?: CompetencyGroupId;
  name: string;

  /** Zero-based display position inside the competency's current group. */
  sortOrder?: number;

  /** Official identifier supplied by the French Ministry of Education. */
  nationalEducationNumber: string;
}

/** A named test can assess one or several competencies from one subject. */
export interface Assessment {
  id: AssessmentId;
  subjectId: SubjectId;
  name: string;
  competencyIds: CompetencyId[];
  scheduledAt?: IsoDateTime;
}

/** A spelling dictation whose score is based on its total word count. */
export interface Dictation {
  id: DictationId;
  name: string;
  /** Legacy single-level word count, retained for automatic migration. */
  totalWords?: number;
  wordCountsByLevel?: [number, number, number];
  /** Snapshot of each student's level so historical rates never change. */
  studentLevels?: Partial<Record<StudentId, DictationLevel>>;
  createdAt: IsoDateTime;
}

/** A student's raw result. The displayed success rate is derived from it. */
export interface StudentDictationResult {
  studentId: StudentId;
  dictationId: DictationId;
  mistakeCount?: number;
  absent?: boolean;
  updatedAt: IsoDateTime;
}

/** A named belt progression, ordered from the easiest to the hardest level. */
export interface CeintureCategory {
  id: CeintureCategoryId;
  name: string;
  levels: CeintureLevel[];
  createdAt: IsoDateTime;
}

export interface CeintureLevel {
  id: CeintureLevelId;
  name: string;
  sortOrder: number;
  /** Hex RGB color. Older levels use the original palette until edited. */
  color?: string;
  /** Optional competency validated when this level is checked. */
  competencyId?: CompetencyId;
}

/** A checked cell means that the student has achieved this belt level. */
export interface StudentCeintureAchievement {
  studentId: StudentId;
  categoryId: CeintureCategoryId;
  levelId: CeintureLevelId;
  updatedAt: IsoDateTime;
}

export enum CompetencyStatus {
  ValidatedPlus = 'validated_plus',
  Validated = 'validated',
  Failed = 'failed',
  InProgress = 'in_progress',
  NotTaken = 'not_taken',
  Absent = 'absent',
}

/** Labels intended for the French user interface. */
export const COMPETENCY_STATUS_LABELS: Readonly<
  Record<CompetencyStatus, string>
> = {
  [CompetencyStatus.ValidatedPlus]: 'Compétence parfaitement validée',
  [CompetencyStatus.Validated]: 'Compétence validée',
  [CompetencyStatus.Failed]: 'Compétence ratée',
  [CompetencyStatus.InProgress]: "Compétence en cours d’acquisition",
  [CompetencyStatus.NotTaken]: 'Encore non passée',
  [CompetencyStatus.Absent]: 'Absent',
};

/**
 * Historical observation made during an assessment between a student and a
 * competency. Persistence is append-only: later observations supersede older
 * ones for the current matrix, without erasing the history.
 * There should be at most one record for a given
 * (studentId, assessmentId, competencyId) tuple.
 */
export interface CompetencyEvaluation {
  id: CompetencyEvaluationId;
  studentId: StudentId;
  assessmentId: AssessmentId;
  competencyId: CompetencyId;
  status: CompetencyStatus;
  updatedAt: IsoDateTime;
}

/** Current status displayed in the student-by-competency tracking matrix. */
export interface StudentCompetencyStatus {
  studentId: StudentId;
  competencyId: CompetencyId;
  status: CompetencyStatus;
  updatedAt: IsoDateTime;
}
