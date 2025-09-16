export type Department = 'SERVICE CLIENTS' | 'RECOUVREMENT' | 'BACK OFFICE' | 'CLIENTS À VALEUR' | 'INTERVENTION' | 'TRANSVERSES/OMG';

export type ProjectManager = 'Mamy Hery' | 'Sarobidy' | 'Zara';

export type ProjectType = 'Agile' | 'TTM' | 'Mixte';

export type Milestone = 'PLANIFICATION DU PROJET (T-1/T0)' | 'MISE EN ŒUVRE (T1/T2)' | 'DEPLOIEMENT/MEP (T3)' | 'ÉVALUATION (T4)' | 'CLOTURE';

export type ProjectStatus = 'Non commencé' | 'En cours' | 'En attente' | 'Annulé' | 'Terminé';

export type TaskPhase = 'Conception' | 'Développement' | 'Test/Correction' | 'Déploiement';

export interface SubTask {
  id: string;
  name: string;
  description: string;
  completed: boolean;
  dueDate?: string;
  assignee?: string;
}

export interface Task {
  id: string;
  name: string;
  description: string;
  phase: TaskPhase;
  progress: number; // 0-100
  subTasks: SubTask[];
  dueDate?: string;
  actualStartDate?: string;
  actualEndDate?: string;
  assignee?: string;
}

export interface Evolution {
  id: string;
  description: string;
  impact: string;
  dateAdded: string;
  impactOnSchedule: number; // days
}

export interface Risk {
  id: string;
  description: string;
  severity: 'Low' | 'Medium' | 'High';
  probability: 'Low' | 'Medium' | 'High';
  mitigation: string;
  status: 'Open' | 'Closed';
  dateIdentified: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  department: Department;
  projectManager: ProjectManager;
  type: ProjectType;
  milestone: Milestone;
  status: ProjectStatus;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  // Enriched fields returned by backend for dashboard convenience
  currentProgress?: number;
  timeConsumed?: number;
  overdueCount?: number;
  tasks: Task[];
  evolutions: Evolution[];
  risks: Risk[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectProgress {
  projectId: string;
  date: string;
  progress: number;
  plannedProgress: number;
}