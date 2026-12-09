import type { AppModalBridge } from './app-modal';
import type { FluencePageController, FluencePageSnapshot } from './fluence-page';
import type { CompetenciesPageController, CompetenciesPageSnapshot } from './competencies-page';
import type { DictationsPageController, DictationsPageSnapshot } from './dictations-page';
import type { CeinturesPageController, CeinturesPageSnapshot } from './ceintures-page';
import type { EvaluationsPageController, EvaluationsPageSnapshot } from './evaluations-page';
import type { StudentsPageController, StudentsPageSnapshot } from './students-page';

export type AppPage = 'competencies' | 'students' | 'evaluations' | 'dictations' | 'ceintures' | 'fluence';

export interface AppNavigationCounts {
  fluence: number;
  competencies: number;
  students: number;
  evaluations: number;
  dictations: number;
  ceintures: number;
}

export interface AppShellSnapshot {
  page: AppPage;
  counts: AppNavigationCounts;
}

export interface AppOptions {
  onFluenceChange?: (snapshot?: FluencePageSnapshot) => void;
  onShellChange: (snapshot: AppShellSnapshot) => void;
  onCompetenciesChange: (snapshot?: CompetenciesPageSnapshot) => void;
  onDictationsChange: (snapshot?: DictationsPageSnapshot) => void;
  onCeinturesChange: (snapshot?: CeinturesPageSnapshot) => void;
  onEvaluationsChange: (snapshot?: EvaluationsPageSnapshot) => void;
  onStudentsChange: (snapshot?: StudentsPageSnapshot) => void;
  modal: AppModalBridge;
}

export interface AppController {
  fluence: FluencePageController;
  competencies: CompetenciesPageController;
  dictations: DictationsPageController;
  ceintures: CeinturesPageController;
  evaluations: EvaluationsPageController;
  students: StudentsPageController;
  navigate: (page: AppPage) => void;
  destroy: () => void;
}
