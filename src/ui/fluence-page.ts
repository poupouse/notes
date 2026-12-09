import type { FluenceGrade, FluenceSession } from '../domain';
import type { FluenceTone } from '../domain/fluence';

export interface FluenceCell {
  studentId: string;
  sessionId: string;
  wordsCorrect?: number;
  grade: FluenceGrade;
  absent?: boolean;
  tone?: FluenceTone;
  label: string;
  legend: string;
  green: number;
}

export interface FluencePageSnapshot {
  search: string;
  selectedStudentId: string;
  students: { id: string; firstName: string }[];
  allStudents: { id: string; firstName: string }[];
  sessions: (FluenceSession & { dateLabel: string; legend: string })[];
  cells: FluenceCell[];
}

export interface FluencePageController {
  setSearch: (value: string) => void;
  selectStudent: (id: string) => void;
  create: () => void;
  edit: (id: string) => void;
  remove: (id: string) => void;
  editScore: (studentId: string, sessionId: string) => void;
}
