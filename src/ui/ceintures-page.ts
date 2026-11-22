export interface CeintureLevelSnapshot {
  id: string;
  name: string;
  sortOrder: number;
  color: string;
  competencyCode?: string;
  competencyLabel?: string;
}

export interface CeintureCategorySnapshot {
  id: string;
  name: string;
  levels: CeintureLevelSnapshot[];
  selected: boolean;
}

export interface CeintureStudentSnapshot {
  id: string;
  firstName: string;
  achievedLevelIds: string[];
}

export interface CeinturesPageSnapshot {
  search: string;
  totalStudentCount: number;
  selectedCategoryName?: string;
  categories: CeintureCategorySnapshot[];
  students: CeintureStudentSnapshot[];
}

export interface CeinturesPageController {
  setSearch: (value: string) => void;
  selectCategory: (categoryId: string) => void;
  create: () => void;
  edit: (categoryId: string) => void;
  remove: (categoryId: string) => void;
  toggleAchievement: (studentId: string, levelId: string) => void;
}
