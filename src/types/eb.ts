export type EBRequestType = 'Evolution' | 'Projet';
export type EBStatus = 'Soumise' | 'Validée' | 'Rejetée' | 'Implémentée';

export interface EB {
  id: string;
  title?: string; // Intitulé / titre de l'EB
  reference: string; // EB-[DEPT]-[YYYY]-[NNN]
  department: string;
  requester: string;
  description?: string;
  objective?: string;
  impactedTool?: string;
  impactIfNotTreated?: string;
  requestType: EBRequestType;
  status: EBStatus;
  validatorName?: string;
  validationDate?: string; // ISO date
  validatorRole?: string; // Conserved for compatibility but not used in UI
  submissionDate?: string; // ISO date (editable)
  rejectionDate?: string; // ISO date
  implementationDate?: string; // ISO date
  projectId?: number | string | null;
  createdAt: string;
  updatedAt: string;
  // joined data
  project?: { id: number | string; name: string } | null;
}
