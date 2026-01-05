export type Department = 'SERVICE CLIENTS' | 'RECOUVREMENT' | 'BACK OFFICE' | 'CLIENTS À VALEUR' | 'INTERVENTION' | 'TRANSVERSES/OMG';

export type ProjectManager = 'Mamy Hery' | 'Sarobidy' | 'Zara';

export type ProjectType = 'Agile' | 'Waterfall' | 'Hybride';

export type Milestone = 'PLANIFICATION DU PROJET (T-1/T0)' | 'MISE EN ŒUVRE (T1/T2)' | 'DEPLOIEMENT/MEP (T3)' | 'ÉVALUATION (T4)' | 'CLOTURE';

export type ProjectStatus = 'Non commencé' | 'En cours' | 'Suspendu' | 'Annulé' | 'Terminé';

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

// Evolution type removed: replaced by EB domain stored in `ebs` table

export type RiskLevel3 = 'mineur' | 'modéré' | 'majeur';
export type RiskStatus = 'Ouvert' | 'Clôturé';
export type RiskCriticality = 'Non significatif' | 'Modéré' | 'Élevé' | 'Critique';
export type RiskEffectiveness = 'Très faible' | 'Faible' | 'Modéré' | 'Élevé' | 'Très élevé';

export interface Risk {
  id: string;
  title: string;
  description: string;
  status: RiskStatus;
  impactClient: RiskLevel3;
  impactEntreprise: RiskLevel3;
  impactOperations: RiskLevel3;
  probability: RiskLevel3;
  criticality: RiskCriticality;
  mitigation?: string;
  dateIdentified: string;
  dateClosed?: string;
  // Nouveaux champs pour le suivi des actions
  preventiveMeasures?: string;
  responsiblePerson?: string;
  actionDeadline?: string;
  monitoringMethod?: string;
  effectivenessRating?: RiskEffectiveness;
  observations?: string;
  averageImpact?: RiskLevel3; // Calculé automatiquement en base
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
  ebReference?: string; // Référence EB si créé depuis un EB
  // Programme parent
  programId?: number | string | null;
  // Enriched fields returned by backend for dashboard convenience
  currentProgress?: number;
  timeConsumed?: number;
  overdueCount?: number;
  tasks: Task[];
  // evolutions removed: use EB list (Expressions de Besoin) instead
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

// Programme (projet mère)
export interface Program {
  id: number | string;
  name: string;
  code?: string | null;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
  // Agrégats (depuis la vue view_program_progress)
  projectsCount?: number;
  totalTasks?: number;
  programmeProgress?: number; // 0..100
}