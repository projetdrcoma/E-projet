import React, { useEffect, useState } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as XLSX from 'xlsx';
import supabase from '../lib/supabase';
import { persistMinActualStartDate, computeProjectProgressWeighted, computeTimeConsumed, computeDelayDays } from '../lib/projectUtils';

export default function DbImport() {
  const { projects } = useApiProjects();
  const [entityType, setEntityType] = useState<'tasks' | 'projects' | 'risks'>('tasks');
  const [projectId, setProjectId] = useState<string | null>(null);
  // Filters for selecting project when importing tasks
  const [managerFilter, setManagerFilter] = useState<string>('__all__');
  const [departmentFilter, setDepartmentFilter] = useState<string>('__all__');
  const [projectSearch, setProjectSearch] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<Array<Record<string, unknown> & { __rowIndex: number; __errors?: string[] }> | null>(null);
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<unknown | null>(null);
  const [uploading, setUploading] = useState(false);
  const [clearing, setClearing] = useState(false);

  const getErrorMessage = (err: unknown) => {
    if (!err) return '';
    if (typeof err === 'string') return err;
    if (err instanceof Error) return err.message;
    if (typeof err === 'object' && 'message' in err) return String((err as { message: unknown }).message);
    return String(err);
  };

  useEffect(() => {
    // reset project search when entity type changes
    setProjectSearch('');
    if ((entityType === 'tasks' || entityType === 'risks') && projects && projects.length > 0) {
      // when filters are active, pick first filtered project
      const filtered = projects.filter(p =>
        (managerFilter === '__all__' || String(p.projectManager) === managerFilter) &&
        (departmentFilter === '__all__' || String(p.department) === departmentFilter)
      );
      const first = (filtered.length > 0 ? filtered[0] : projects[0]);
      setProjectId(String(first.id));
    }
  }, [projects, entityType, managerFilter, departmentFilter]);

  // helpers to parse dates (accept dd/mm/yyyy) and percentages (e.g. '60%' or 0.6)
  const parseDate = (val: unknown) => {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val.getTime())) return val.toISOString();
    const s = String(val).trim();
    if (/^\d{4}[-/]\d{2}[-/]\d{2}/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    const dm = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dm) {
      const day = dm[1].padStart(2, '0');
      const month = dm[2].padStart(2, '0');
      const year = dm[3];
      const iso = `${year}-${month}-${day}`;
      const d = new Date(iso);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    const maybe = new Date(s);
    if (!isNaN(maybe.getTime())) return maybe.toISOString();
    return null;
  };

  const parseProgress = (val: unknown) => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') {
      if (val > 0 && val <= 1) return Math.round(val * 100);
      return Math.round(val);
    }
    const s = String(val).trim().replace('\u00A0','');
    const pct = s.replace('%','').replace(',', '.').trim();
    if (/^[0-9]+(\.[0-9]+)?$/.test(pct)) {
      const n = Number(pct);
      if (s.includes('%')) return Math.round(n);
      if (n > 0 && n <= 1) return Math.round(n * 100);
      return Math.round(n);
    }
    return 0;
  };

  const formatDisplayDate = (iso: string | null) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    } catch {
      return '';
    }
  };

  // parse file immediately on selection to show preview
  useEffect(() => {
    if (!file) {
      setPreviewRows(null);
      setSelectedRows({});
      return;
    }

    (async () => {
      try {
        setMessage('Prévisualisation du fichier...');
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', header: 0, raw: false }) as Array<Record<string, unknown>>;

        const parsed = (rows || []).map((r: Record<string, unknown>, idx: number) => {
          if (entityType === 'tasks') {
            const mapped = {
              __rowIndex: idx,
              name: String(r['name'] ?? r['Name'] ?? ''),
              description: String(r['description'] ?? r['Description'] ?? ''),
              phase: String(r['phase'] ?? r['Phase'] ?? ''),
              progress: parseProgress(r['progress'] ?? r['Progress'] ?? r['Progress'] ?? ''),
              due_date: parseDate(r['dueDate'] ?? r['due_date'] ?? r['DueDate'] ?? r['Due'] ?? r['Due Date']),
              assignee: String(r['assignee'] ?? r['Assignee'] ?? ''),
              actual_start_date: parseDate(r['actualStartDate'] ?? r['actual_start_date'] ?? r['ActualStartDate']),
              actual_end_date: parseDate(r['actualEndDate'] ?? r['actual_end_date'] ?? r['ActualEndDate']),
              project_id: projectId ? Number(projectId) : null,
            };
            const errors: string[] = [];
            if (!mapped.name || String(mapped.name).trim().length === 0) errors.push('name requis');
            if (mapped.progress != null && (isNaN(mapped.progress) || mapped.progress < 0 || mapped.progress > 100)) errors.push('progress doit être entre 0 et 100');
            if (mapped.assignee && !String(mapped.assignee).includes('@')) errors.push('assignee semble invalide (email attendu)');
            return { ...mapped, __errors: errors };
          }

          if (entityType === 'risks') {
            const mapped = {
              __rowIndex: idx,
              title: String(r['title'] ?? r['Title'] ?? r['name'] ?? r['Name'] ?? ''),
              description: String(r['description'] ?? r['Description'] ?? ''),
              status: String(r['status'] ?? r['Status'] ?? 'Ouvert'),
              impact_client: String(r['impactClient'] ?? r['impact_client'] ?? r['ImpactClient'] ?? 'modéré'),
              impact_entreprise: String(r['impactEntreprise'] ?? r['impact_entreprise'] ?? r['ImpactEntreprise'] ?? 'modéré'),
              impact_operations: String(r['impactOperations'] ?? r['impact_operations'] ?? r['ImpactOperations'] ?? 'modéré'),
              probability: String(r['probability'] ?? r['Probability'] ?? 'modéré'),
              criticality: String(r['criticality'] ?? r['Criticality'] ?? 'Modéré'),
              mitigation: String(r['mitigation'] ?? r['Mitigation'] ?? ''),
              date_identified: parseDate(r['dateIdentified'] ?? r['date_identified'] ?? r['DateIdentified']),
              date_closed: parseDate(r['dateClosed'] ?? r['date_closed'] ?? r['DateClosed']),
              preventive_measures: String(r['preventiveMeasures'] ?? r['preventive_measures'] ?? r['PreventiveMeasures'] ?? ''),
              responsible_person: String(r['responsiblePerson'] ?? r['responsible_person'] ?? r['ResponsiblePerson'] ?? ''),
              action_deadline: parseDate(r['actionDeadline'] ?? r['action_deadline'] ?? r['ActionDeadline']),
              monitoring_method: String(r['monitoringMethod'] ?? r['monitoring_method'] ?? r['MonitoringMethod'] ?? ''),
              effectiveness_rating: r['effectivenessRating'] ?? r['effectiveness_rating'] ?? r['EffectivenessRating'] ?? null,
              observations: String(r['observations'] ?? r['Observations'] ?? ''),
              project_id: r['projectId'] ?? r['project_id'] ?? (projectId ? Number(projectId) : null),
            };
            const errors: string[] = [];
            if (!mapped.title || String(mapped.title).trim().length === 0) errors.push('title requis');
            if (!['mineur', 'modéré', 'majeur'].includes(mapped.impact_client)) errors.push('impact_client doit être mineur/modéré/majeur');
            if (!['mineur', 'modéré', 'majeur'].includes(mapped.impact_entreprise)) errors.push('impact_entreprise doit être mineur/modéré/majeur');
            if (!['mineur', 'modéré', 'majeur'].includes(mapped.impact_operations)) errors.push('impact_operations doit être mineur/modéré/majeur');
            if (!['mineur', 'modéré', 'majeur'].includes(mapped.probability)) errors.push('probability doit être mineur/modéré/majeur');
            if (mapped.effectiveness_rating && !['Très faible', 'Faible', 'Modéré', 'Élevé', 'Très élevé'].includes(mapped.effectiveness_rating)) {
              errors.push('effectiveness_rating invalide');
            }
            return { ...mapped, __errors: errors };
          }

          // projects mapping
          const mapped = {
            __rowIndex: idx,
            name: String(r['name'] ?? r['Name'] ?? ''),
            description: String(r['description'] ?? r['Description'] ?? ''),
            department: String(r['department'] ?? r['Department'] ?? ''),
            project_manager: String(r['projectManager'] ?? r['project_manager'] ?? r['ProjectManager'] ?? ''),
            type: String(r['type'] ?? r['Type'] ?? ''),
            milestone: String(r['milestone'] ?? r['Milestone'] ?? ''),
            status: String(r['status'] ?? r['Status'] ?? 'Non commencé'),
            planned_start_date: parseDate(r['plannedStartDate'] ?? r['planned_start_date'] ?? r['PlannedStartDate']),
            planned_end_date: parseDate(r['plannedEndDate'] ?? r['planned_end_date'] ?? r['PlannedEndDate']),
            actual_start_date: parseDate(r['actualStartDate'] ?? r['actual_start_date'] ?? r['ActualStartDate']),
            actual_end_date: parseDate(r['actualEndDate'] ?? r['actual_end_date'] ?? r['ActualEndDate']),
          };
          const errors: string[] = [];
          if (!mapped.name || String(mapped.name).trim().length === 0) errors.push('name requis');
          if (mapped.planned_start_date && isNaN(new Date(mapped.planned_start_date).getTime())) errors.push('plannedStartDate invalide');
          if (mapped.planned_end_date && isNaN(new Date(mapped.planned_end_date).getTime())) errors.push('plannedEndDate invalide');
          return { ...mapped, __errors: errors };
        });

        setPreviewRows(parsed);
        // default: select rows without errors
        const sel: Record<number, boolean> = {};
        parsed.forEach((r) => { sel[r.__rowIndex] = (r.__errors || []).length === 0; });
        setSelectedRows(sel);
        setMessage('Prévisualisation prête');
      } catch (e) {
        console.error('Preview parse failed', e);
        setMessage(`Impossible de prévisualiser le fichier: ${(e as Error)?.message || String(e)}`);
        setPreviewRows(null);
        setSelectedRows({});
      }
    })();
  }, [file, projectId, entityType]);

  const downloadTemplate = async () => {
    try {
      setMessage('Génération du template...');
      let headers: string[] = [];
      let exampleRow: string[] = [];
      if (entityType === 'tasks') {
        headers = ['name','description','phase','progress','dueDate','assignee','actualStartDate','actualEndDate'];
        // example dates in dd/mm/yyyy
        exampleRow = ['Example task','Une description','dev','0','31/12/2025','alice@example.com','',''];
      } else if (entityType === 'projects') {
        headers = ['name','description','department','projectManager','type','milestone','status','plannedStartDate','plannedEndDate','actualStartDate','actualEndDate'];
        // example dates in dd/mm/yyyy
        exampleRow = ['Example project','Une description','SERVICE CLIENTS','Mamy Hery','TTM','PLANIFICATION DU PROJET (T-1/T0)','En cours','01/10/2025','31/12/2025','',''];
      } else {
        // risks handled by separate function
        return downloadTemplateRisk();
      }
      const aoa = [headers, exampleRow];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'template');

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = entityType === 'tasks' ? 'phase-glide-template-tasks.xlsx' : 'phase-glide-template-projects.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setMessage('Template généré. Vérifiez vos téléchargements.');
    } catch (err) {
      console.error('Template generation failed', err);
      setMessage('Impossible de générer le template côté client.');
    }
  };

  // Dedicated template generator for risks
  const downloadTemplateRisk = async () => {
    try {
      console.log('Generating risk template with 17 columns...');
      setMessage('Génération du template Risques...');
      const headers = [
        'title','description','status','impactClient','impactEntreprise','impactOperations','probability',
        'criticality','mitigation','dateIdentified','dateClosed',
        'preventiveMeasures','responsiblePerson','actionDeadline','monitoringMethod','effectivenessRating','observations'
      ];
      console.log('📊 Headers count:', headers.length);
      
      const example = [
        'Panne critique','Impact majeur sur la production','Ouvert','majeur','majeur','majeur','majeur',
        'Critique','Mettre en place un plan de continuité','01/10/2025','',
        'Formation du personnel, mise à jour des procédures','Jean Dupont','15/11/2025','Réunion mensuelle de suivi','Élevé','Risque maîtrisé'
      ];
      console.log('📋 Example count:', example.length);
      
      // Vérification de cohérence
      if (headers.length !== example.length) {
        console.error('❌ Headers and example arrays have different lengths!', headers.length, 'vs', example.length);
        throw new Error(`Incohérence des données: ${headers.length} colonnes vs ${example.length} valeurs d'exemple`);
      }
      const aoa = [headers, example];
      console.log('AOA dimensions:', aoa.length, 'rows,', aoa[0].length, 'columns');
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'template');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'phase-glide-template-risks.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      console.log('Risk template downloaded successfully');
      setMessage('Template Risques généré.');
    } catch (e) {
      console.error('Error generating risk template:', e);
      setMessage('Impossible de générer le template Risques');
    }
  };

  const upload = async () => {
    if (!file) {
      setMessage('Aucun fichier sélectionné.');
      return;
    }
    if (entityType === 'tasks' && !projectId) {
      setMessage("Sélectionnez d'abord un projet.");
      return;
    }

    setUploading(true);
    setMessage('Lecture du fichier...');
    try {
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];

    // Parse rows; use raw:false for consistent strings
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', header: 0, raw: false }) as Array<Record<string, unknown>>;
      if (!rows || rows.length === 0) {
        setMessage('Le fichier ne contient aucune ligne.');
        setUploading(false);
        return;
      }

      // if previewRows exists, use selected rows; otherwise fallback to parsing again
      let toInsert: Array<Record<string, unknown>> = [];
      if (previewRows && Object.keys(selectedRows).length > 0) {
        if (entityType === 'tasks') {
          toInsert = previewRows.filter(r => selectedRows[r.__rowIndex]).map(r => ({
            name: r.name,
            description: r.description,
            phase: r.phase,
            progress: r.progress,
            due_date: r.due_date,
            assignee: r.assignee,
            actual_start_date: r.actual_start_date,
            actual_end_date: r.actual_end_date,
            project_id: Number(projectId),
          }));
        } else if (entityType === 'projects') {
          toInsert = previewRows.filter(r => selectedRows[r.__rowIndex]).map(r => ({
            name: r.name,
            description: r.description,
            department: r.department || null,
            project_manager: r.project_manager || null,
            type: r.type || null,
            milestone: r.milestone || null,
            status: r.status || 'Non commencé',
            planned_start_date: r.planned_start_date || null,
            planned_end_date: r.planned_end_date || null,
            actual_start_date: r.actual_start_date || null,
            actual_end_date: r.actual_end_date || null,
          }));
        } else if (entityType === 'risks') {
          toInsert = previewRows.filter(r => selectedRows[r.__rowIndex]).map(r => ({
            title: r.title,
            description: r.description || null,
            status: r.status || 'Ouvert',
            impact_client: r.impact_client || 'modéré',
            impact_entreprise: r.impact_entreprise || 'modéré',
            impact_operations: r.impact_operations || 'modéré',
            probability: r.probability || 'modéré',
            criticality: r.criticality || 'Modéré',
            mitigation: r.mitigation || null,
            date_identified: r.date_identified || null,
            date_closed: r.date_closed || null,
            preventive_measures: r.preventive_measures || null,
            responsible_person: r.responsible_person || null,
            action_deadline: r.action_deadline || null,
            monitoring_method: r.monitoring_method || null,
            effectiveness_rating: r.effectiveness_rating || null,
            observations: r.observations || null,
            project_id: r.project_id || (projectId ? Number(projectId) : null),
          }));
        }
      } else {
        // fallback: use the previous mapping
        if (entityType === 'tasks') {
          const mapped = rows.map((r) => ({
            name: String(r['name'] ?? r['Name'] ?? ''),
            description: String(r['description'] ?? r['Description'] ?? ''),
            phase: String(r['phase'] ?? r['Phase'] ?? ''),
            progress: parseProgress(r['progress'] ?? r['Progress'] ?? ''),
            due_date: parseDate(r['dueDate'] ?? r['due_date'] ?? r['DueDate'] ?? r['Due'] ?? r['Due Date']),
            assignee: String(r['assignee'] ?? r['Assignee'] ?? ''),
            actual_start_date: parseDate(r['actualStartDate'] ?? r['actual_start_date'] ?? r['ActualStartDate']),
            actual_end_date: parseDate(r['actualEndDate'] ?? r['actual_end_date'] ?? r['ActualEndDate']),
            project_id: Number(projectId),
          })).filter((row) => row.name.trim().length > 0);
          toInsert = mapped;
        } else if (entityType === 'projects') {
          const mapped = rows.map((r) => ({
            name: String(r['name'] ?? r['Name'] ?? ''),
            description: String(r['description'] ?? r['Description'] ?? ''),
            department: (r['department'] ?? r['Department'] ?? null) as unknown,
            project_manager: (r['projectManager'] ?? r['project_manager'] ?? r['ProjectManager'] ?? null) as unknown,
            type: (r['type'] ?? r['Type'] ?? null) as unknown,
            milestone: (r['milestone'] ?? r['Milestone'] ?? null) as unknown,
            status: String(r['status'] ?? r['Status'] ?? 'Non commencé'),
            planned_start_date: parseDate(r['plannedStartDate'] ?? r['planned_start_date'] ?? r['PlannedStartDate']),
            planned_end_date: parseDate(r['plannedEndDate'] ?? r['planned_end_date'] ?? r['PlannedEndDate']),
            actual_start_date: parseDate(r['actualStartDate'] ?? r['actual_start_date'] ?? r['ActualStartDate']),
            actual_end_date: parseDate(r['actualEndDate'] ?? r['actual_end_date'] ?? r['ActualEndDate']),
          })).filter((row) => row.name.trim().length > 0);
          toInsert = mapped;
        } else if (entityType === 'risks') {
          const mapped = rows.map((r) => ({
            title: String(r['title'] ?? r['Title'] ?? r['name'] ?? r['Name'] ?? ''),
            description: String(r['description'] ?? r['Description'] ?? ''),
            status: String(r['status'] ?? r['Status'] ?? 'Ouvert'),
            impact_client: String(r['impactClient'] ?? r['impact_client'] ?? r['ImpactClient'] ?? 'modéré'),
            impact_entreprise: String(r['impactEntreprise'] ?? r['impact_entreprise'] ?? r['ImpactEntreprise'] ?? 'modéré'),
            impact_operations: String(r['impactOperations'] ?? r['impact_operations'] ?? r['ImpactOperations'] ?? 'modéré'),
            probability: String(r['probability'] ?? r['Probability'] ?? 'modéré'),
            criticality: String(r['criticality'] ?? r['Criticality'] ?? 'Modéré'),
            mitigation: String(r['mitigation'] ?? r['Mitigation'] ?? ''),
            date_identified: parseDate(r['dateIdentified'] ?? r['date_identified'] ?? r['DateIdentified']),
            date_closed: parseDate(r['dateClosed'] ?? r['date_closed'] ?? r['DateClosed']),
            preventive_measures: String(r['preventiveMeasures'] ?? r['preventive_measures'] ?? r['PreventiveMeasures'] ?? ''),
            responsible_person: String(r['responsiblePerson'] ?? r['responsible_person'] ?? r['ResponsiblePerson'] ?? ''),
            action_deadline: parseDate(r['actionDeadline'] ?? r['action_deadline'] ?? r['ActionDeadline']),
            monitoring_method: String(r['monitoringMethod'] ?? r['monitoring_method'] ?? r['MonitoringMethod'] ?? ''),
            effectiveness_rating: r['effectivenessRating'] ?? r['effectiveness_rating'] ?? r['EffectivenessRating'] ?? null,
            observations: String(r['observations'] ?? r['Observations'] ?? ''),
            project_id: r['projectId'] ?? r['project_id'] ?? (projectId ? Number(projectId) : null),
          })).filter((row) => row.title.trim().length > 0);
          toInsert = mapped;
        }
      }

      if (toInsert.length === 0) {
        setMessage('Aucune ligne sélectionnée pour l\'import.');
        setUploading(false);
        return;
      }

      setMessage(`Import de ${toInsert.length} lignes...`);
      let inserted: unknown[] | null = null;
      let error: unknown = null;
      if (entityType === 'tasks') {
        const res = await supabase.from('tasks').insert(toInsert).select();
        inserted = (res.data as unknown[] | null) ?? null;
        error = res.error;
      } else if (entityType === 'projects') {
        const res = await supabase.from('projects').insert(toInsert).select();
        inserted = (res.data as unknown[] | null) ?? null;
        error = res.error;
      } else if (entityType === 'risks') {
        const res = await supabase.from('risks').insert(toInsert).select();
        inserted = (res.data as unknown[] | null) ?? null;
        error = res.error;
      }
      if (error) {
        console.error('Import error', error);
        setMessage(`Erreur lors de l'import: ${getErrorMessage(error)}`);
        setResult({ error });
        setUploading(false);
        return;
      }

      setResult({ insertedCount: (inserted || []).length, inserted });
      if (entityType === 'tasks') {
        setMessage(`Import réussi: ${(inserted || []).length} tâches insérées.`);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId } }));
        try { await persistMinActualStartDate(projectId); } catch (e) { console.warn('persist min after import failed', e); }
      } else if (entityType === 'projects') {
        setMessage(`Import réussi: ${(inserted || []).length} projets insérés.`);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('projects:imported', { detail: { count: (inserted || []).length } }));
      } else {
        setMessage(`Import réussi: ${(inserted || []).length} risques insérés.`);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('risks:updated', { detail: { projectId } }));
      }
    } catch (err) {
      console.error('Upload failed', err);
      setMessage(`Erreur lors de l'import: ${(err as Error)?.message || String(err)}`);
      setResult({ error: String(err) });
    } finally {
      setUploading(false);
    }
  };

  // Export EB template + export current EBs to XLSX
  const downloadTemplateEB = async () => {
    try {
      setMessage('Génération du template EB...');
      const headers = ['department','requester','description','objective','impactedTool','impactIfNotTreated','requestType','status','validatorName','validatorRole','validationDate','projectId'];
      const example = ['SERVICE CLIENTS','Alice','Description de la demande','Objectif','OutilX','Perte de CA','Evolution','Soumise','M. Dupont','CTO','01/10/2025',''];
      const aoa = [headers, example];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'template');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'phase-glide-template-ebs.xlsx'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage('Template EB généré.');
    } catch (e) { setMessage('Impossible de générer le template EB'); }
  };

  const exportEBs = async () => {
    try {
      setMessage('Export EB...');
      const { data } = await supabase.from('ebs').select('*');
      const rows = (data ?? []) as Array<Record<string, unknown>>;
      if (!rows || rows.length === 0) { setMessage('Aucun EB à exporter'); return; }
      const aoa: Array<Array<unknown>> = [];
      const headers = ['id','reference','department','requester','description','objective','impacted_tool','impact_if_not_treated','request_type','status','validator_name','validator_role','validation_date','project_id','created_at'];
      aoa.push(headers);
      (rows || []).forEach((r) => {
        aoa.push([
          r['id'], r['reference'], r['department'], r['requester'], r['description'], r['objective'],
          r['impacted_tool'], r['impact_if_not_treated'], r['request_type'], r['status'],
          r['validator_name'], r['validator_role'], r['validation_date'], r['project_id'], r['created_at'],
        ]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'ebs');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'phase-glide-ebs.xlsx'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage('Export EB généré.');
    } catch (e) { setMessage('Export EB échoué: ' + ((e as Error)?.message||String(e))); }
  };

  // Generic exporter for any table name
  const exportTable = async (tableName: string) => {
    try {
      setMessage(`Export ${tableName} en cours...`);
      let rows: Array<Record<string, unknown>> | null = null;
      let error: unknown = null;
      if (tableName === 'projects') {
        const res = await supabase.from('projects').select('*, tasks(*), slippages(*)');
        rows = (res.data as Array<Record<string, unknown>> | null) ?? null;
        error = res.error;
      } else if (tableName === 'tasks') {
        const res = await supabase.from('tasks').select('*');
        rows = (res.data as Array<Record<string, unknown>> | null) ?? null;
        error = res.error;
      } else {
        const res = await supabase.from(tableName).select('*');
        rows = (res.data as Array<Record<string, unknown>> | null) ?? null;
        error = res.error;
      }
      if (error) throw error;
      if (!rows || rows.length === 0) {
        setMessage(`Aucune donnée dans la table ${tableName}`);
        return;
      }

      // For projects, append computed KPI columns
      let headers: string[];
      if (tableName === 'projects') {
        const computedCols = ['taux_avancement_pct','delai_consomme_pct','duree_retard_j'];
        const first = rows[0] as Record<string, unknown>;
        headers = [...Object.keys(first), ...computedCols];
      } else if (tableName === 'tasks') {
        const first = rows[0] as Record<string, unknown>;
        headers = [...Object.keys(first), 'statut_deduit'];
      } else {
        const first = rows[0] as Record<string, unknown>;
        headers = Object.keys(first);
      }

      // Convert rows to plain values and normalize Dates
      const aoa: Array<Array<unknown>> = [];
      aoa.push(headers);
      rows.forEach((r: Record<string, unknown>) => {
        let augmented = r;
        if (tableName === 'projects') {
          // Try to load configured weights from localStorage (optional); fallback to defaults inside helper
          let weights: unknown = undefined;
          try { weights = JSON.parse(localStorage.getItem('pg:phaseWeights') || 'null') || undefined; } catch (e) { console.warn('parse weights failed', e); }
          const progress = Math.max(0, Math.min(100, Math.round(computeProjectProgressWeighted(augmented, weights) || 0)));
          const timeConsumed = Math.max(0, Math.min(100, Math.round(computeTimeConsumed(augmented) || 0)));
          const delayDays = Math.max(0, Math.floor(computeDelayDays(augmented) || 0));
          augmented = { ...r, taux_avancement_pct: progress, delai_consomme_pct: timeConsumed, duree_retard_j: delayDays };
        } else if (tableName === 'tasks') {
          const p = Number(r.progress ?? 0);
          const statut = p >= 100 ? 'Terminé' : (p > 0 ? 'En cours' : 'Non commencé');
          augmented = { ...r, statut_deduit: statut };
        }
        const row = headers.map(h => {
          const v = (augmented as Record<string, unknown>)[h];
          if (v === null || v === undefined) return '';
          if (v instanceof Date) return v.toISOString();
          return typeof v === 'object' ? JSON.stringify(v) : String(v);
        });
        aoa.push(row);
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, tableName);
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `phase-glide-${tableName}.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage(`Export ${tableName} généré.`);
    } catch (e) {
      console.error('exportTable error', e);
      setMessage(`Export ${tableName} échoué: ${(e as Error)?.message || String(e)}`);
    }
  };

  // Export multiple tables into one workbook, each table in its own sheet
  const exportAllTables = async (tables: string[]) => {
    try {
      setMessage('Export multi-tables en cours...');
      const wb = XLSX.utils.book_new();
      for (const tableName of tables) {
        try {
          let rows: Array<Record<string, unknown>> | null = null;
          let error: unknown = null;
          if (tableName === 'projects') {
            ({ data: rows, error } = await supabase.from('projects').select('*, tasks(*), slippages(*)'));
          } else if (tableName === 'tasks') {
            ({ data: rows, error } = await supabase.from('tasks').select('*'));
          } else {
            ({ data: rows, error } = await supabase.from(tableName).select('*'));
          }
          if (error) {
            console.warn(`Skipping ${tableName} due to error`, error);
            continue;
          }
          if (!rows || rows.length === 0) {
            // create empty sheet with header placeholder
            const ws = XLSX.utils.aoa_to_sheet([['no_rows']]);
            XLSX.utils.book_append_sheet(wb, ws, tableName);
            continue;
          }

          // compute union of keys; if projects, add computed metrics
          const headerSet = new Set<string>();
          rows.forEach((r: Record<string, unknown>) => Object.keys(r || {}).forEach(k => headerSet.add(k)));
          if (tableName === 'projects') {
            headerSet.add('taux_avancement_pct');
            headerSet.add('delai_consomme_pct');
            headerSet.add('duree_retard_j');
          } else if (tableName === 'tasks') {
            headerSet.add('statut_deduit');
          }
          const headers = Array.from(headerSet);

          const aoa: Array<Array<unknown>> = [];
          aoa.push(headers);
          rows.forEach((r: Record<string, unknown>) => {
            let augmented: Record<string, unknown> = r;
            if (tableName === 'projects') {
              let weights: unknown = undefined;
              try { weights = JSON.parse(localStorage.getItem('pg:phaseWeights') || 'null') || undefined; } catch (e) { console.warn('parse weights failed', e); }
              const progress = Math.max(0, Math.min(100, Math.round(computeProjectProgressWeighted(augmented, weights) || 0)));
              const timeConsumed = Math.max(0, Math.min(100, Math.round(computeTimeConsumed(augmented) || 0)));
              const delayDays = Math.max(0, Math.floor(computeDelayDays(augmented) || 0));
              augmented = { ...r, taux_avancement_pct: progress, delai_consomme_pct: timeConsumed, duree_retard_j: delayDays };
            } else if (tableName === 'tasks') {
              const p = Number(r['progress'] ?? 0);
              const statut = p >= 100 ? 'Terminé' : (p > 0 ? 'En cours' : 'Non commencé');
              augmented = { ...r, statut_deduit: statut };
            }
            const row = headers.map(h => {
              const v = (augmented as Record<string, unknown>)[h];
              if (v === null || v === undefined) return '';
              if (v instanceof Date) return v.toISOString();
              return typeof v === 'object' ? JSON.stringify(v) : String(v);
            });
            aoa.push(row);
          });
          const ws = XLSX.utils.aoa_to_sheet(aoa);
          XLSX.utils.book_append_sheet(wb, ws, tableName.substring(0,31)); // sheet names max 31 chars
        } catch (e) {
          console.error('exportAllTables inner error for', tableName, e);
        }
      }

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `phase-glide-all-tables.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage('Export multi-tables généré.');
    } catch (e) {
      console.error('exportAllTables error', e);
      setMessage('Export multi-tables échoué: ' + ((e as Error)?.message || String(e)));
    }
  };

  const clearProjectTasks = async () => {
    if (!projectId) {
      setMessage("Sélectionnez d'abord un projet.");
      return;
    }

    // confirmation
    const ok = window.confirm("Confirmez-vous la suppression de toutes les tâches liées à ce projet ? Cette action est irréversible.");
    if (!ok) return;

    try {
      setClearing(true);
      setMessage('Suppression des tâches en cours...');
      const { data, error } = await supabase.from('tasks').delete().eq('project_id', Number(projectId)).select();
      if (error) {
        console.error('Clear project tasks error', error);
        setMessage(`Erreur lors de la suppression: ${error.message}`);
        setResult({ error });
        return;
      }

      setResult({ deletedCount: (data || []).length, deleted: data });
      setMessage(`Suppression réussie: ${(data || []).length} tâches supprimées.`);

      // clear preview & selection if any
      setPreviewRows(null);
      setSelectedRows({});

      // dispatch a global event so other parts of the app can refresh
      // Notify other parts of the app that tasks changed so they can refresh
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('project:tasks:cleared', { detail: { projectId } }));
        window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId } }));
      }
      try { await persistMinActualStartDate(projectId); } catch (e) { console.warn('persist min after clear failed', e); }
    } catch (err) {
      console.error('clearProjectTasks failed', err);
      setMessage(`Erreur lors de la suppression: ${(err as Error)?.message || String(err)}`);
      setResult({ error: String(err) });
    } finally {
      setClearing(false);
    }
  };

  const clearProjects = async () => {
    const ok = window.confirm('Confirmez-vous la suppression de tous les projets ? Cette action supprimera également les tâches liées et est irréversible.');
    if (!ok) return;
    try {
      setClearing(true);
      setMessage('Suppression des projets en cours...');
      const { data, error } = await supabase.from('projects').delete().select();
      if (error) {
        console.error('Clear projects error', error);
        setMessage(`Erreur lors de la suppression: ${error.message}`);
        setResult({ error });
        return;
      }
      setResult({ deletedCount: (data || []).length, deleted: data });
      setMessage(`Suppression réussie: ${(data || []).length} projets supprimés.`);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('projects:cleared', { detail: {} }));
    } catch (e) {
      console.error('clearProjects failed', e);
      setMessage(`Erreur lors de la suppression: ${(e as Error)?.message || String(e)}`);
      setResult({ error: String(e) });
    } finally {
      setClearing(false);
    }
  };

  const clearRisks = async () => {
    const ok = window.confirm('Confirmez-vous la suppression de tous les risques ? Cette action est irréversible.');
    if (!ok) return;
    try {
      setClearing(true);
      setMessage('Suppression des risques en cours...');
      const { data, error } = await supabase.from('risks').delete().select();
      if (error) {
        console.error('Clear risks error', error);
        setMessage(`Erreur lors de la suppression: ${error.message}`);
        setResult({ error });
        return;
      }
      setResult({ deletedCount: (data || []).length, deleted: data });
      setMessage(`Suppression réussie: ${(data || []).length} risques supprimés.`);
    } catch (e) {
      console.error('clearRisks failed', e);
      setMessage(`Erreur lors de la suppression: ${(e as Error)?.message || String(e)}`);
      setResult({ error: String(e) });
    } finally {
      setClearing(false);
    }
  };

  // Danger zone: clear all data across all tables
  const clearAllData = async () => {
    const ok = window.confirm('ATTENTION: Cela va supprimer TOUTES les données (toutes les tables). Êtes-vous sûr ?');
    if (!ok) return;
    const ok2 = window.confirm('Dernière confirmation: cette action est IRRÉVERSIBLE. Confirmez la suppression de toutes les données.');
    if (!ok2) return;

    try {
      setClearing(true);
      setMessage('Réinitialisation complète en cours...');

      // Delete in dependency-safe order (children -> parents)
      // Adjust order if your schema differs
      const tablesInOrder = [
        'reminders',
        'task_delays',
        'subtasks',
        'slippages',
        'tasks',
        'risks',
        'ebs',
        'projects',
      ];

      let totalDeleted = 0;
      for (const t of tablesInOrder) {
        try {
          const { data, error } = await supabase.from(t).delete().neq('id', -1).select();
          if (error) {
            console.warn(`Suppression ignorée pour ${t}:`, error.message);
            continue;
          }
          totalDeleted += (data || []).length;
        } catch (e) {
          console.warn(`Erreur pendant la suppression de ${t}:`, (e as Error)?.message || String(e));
        }
      }

      setPreviewRows(null);
      setSelectedRows({});
      setFile(null);
      setResult(null);
      setMessage(`Réinitialisation terminée. Lignes supprimées: ${totalDeleted}.`);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('projects:cleared', { detail: {} }));
        window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId: null } }));
      }
    } catch (e) {
      console.error('clearAllData failed', e);
      setMessage(`Erreur lors de la réinitialisation: ${getErrorMessage(e)}`);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-6">
      <h1 className="text-2xl font-bold mb-4">Import Massif</h1>
      <div className="mb-4">
        <Label>Importer</Label>
        <div className="flex gap-2 mt-2">
          <Button variant={entityType === 'tasks' ? undefined : 'outline'} onClick={() => setEntityType('tasks')}>Tâches</Button>
          <Button variant={entityType === 'projects' ? undefined : 'outline'} onClick={() => setEntityType('projects')}>Projets</Button>
          <Button variant={entityType === 'risks' ? undefined : 'outline'} onClick={() => setEntityType('risks')}>Risques</Button>
        </div>
      </div>
      <div className="mb-4">
        {(entityType === 'tasks' || entityType === 'risks') && (
          <div>
            <Label>Projet</Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2 mt-2">
              <div>
                <Label className="text-xs">Chef de projet</Label>
                <Select value={managerFilter} onValueChange={setManagerFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{managerFilter === '__all__' ? 'Tous' : managerFilter}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="min-w-[280px]">
                    <SelectItem value="__all__">Tous</SelectItem>
                    {Array.from(new Set(projects.map(p => p.projectManager).filter(Boolean))).map(m => (
                      <SelectItem key={String(m)} value={String(m)}>{String(m)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Département</Label>
                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{departmentFilter === '__all__' ? 'Tous' : departmentFilter}</SelectValue>
                  </SelectTrigger>
                  <SelectContent className="min-w-[280px]">
                    <SelectItem value="__all__">Tous</SelectItem>
                    {Array.from(new Set(projects.map(p => p.department).filter(Boolean))).map(d => (
                      <SelectItem key={String(d)} value={String(d)}>{String(d)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs">Projet (recherche)</Label>
                <div className="border rounded">
                  <div className="p-2">
                    <Input placeholder="Rechercher un projet..." value={projectSearch} onChange={(e) => setProjectSearch(e.target.value)} />
                  </div>
                  <div className="max-h-48 overflow-auto">
                    <div className="space-y-1 p-2">
                      {projects
                        .filter(p => (managerFilter === '__all__' || String(p.projectManager) === managerFilter) && (departmentFilter === '__all__' || String(p.department) === departmentFilter))
                        .filter(p => !projectSearch || p.name.toLowerCase().includes(projectSearch.toLowerCase()) || String(p.id).includes(projectSearch))
                        .map(p => (
                          <div key={p.id} className={`p-2 rounded hover:bg-slate-100 cursor-pointer ${String(projectId) === String(p.id) ? 'bg-slate-100' : ''}`} onClick={() => setProjectId(String(p.id))}>
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-muted-foreground">{p.department} — Chef: {p.projectManager}</div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="mt-2">
          <Label>Template</Label>
          <div className="flex gap-2 mt-2 items-center">
            <Button 
              onClick={() => (entityType === 'risks' ? downloadTemplateRisk() : downloadTemplate())}
            >
              Télécharger le template XLSX
            </Button>
            <span className="text-sm text-muted-foreground">
              {entityType === 'tasks'
                ? 'Template Tâches (8 colonnes)'
                : entityType === 'projects'
                  ? 'Template Projets (11 colonnes)'
                  : 'Template Risques (17 colonnes)'}
            </span>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <Label>Fichier XLSX rempli</Label>
        <Input type="file" accept=".xlsx, .xls" onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFile(e.target.files?.[0] ?? null)} />
      </div>

      {previewRows && (
        <div className="mb-4">
          <h3 className="font-semibold mb-2">Prévisualisation</h3>
          <div className="flex gap-2 mb-2">
            <Button onClick={() => {
              const sel: Record<number, boolean> = {};
              previewRows.forEach((r: Record<string, unknown> & { __rowIndex: number }) => sel[r.__rowIndex] = true);
              setSelectedRows(sel);
            }}>Tout sélectionner</Button>
            <Button onClick={() => setSelectedRows({})}>Tout désélectionner</Button>
            <Button onClick={() => {
              const sel: Record<number, boolean> = {};
              previewRows.forEach((r: Record<string, unknown> & { __rowIndex: number; __errors?: string[] }) => sel[r.__rowIndex] = (r.__errors || []).length === 0);
              setSelectedRows(sel);
            }}>Sélectionner valides</Button>
          </div>

          <div className="overflow-auto max-h-60 border rounded p-2 bg-white">
            {entityType === 'tasks' && (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-1">#</th>
                    <th className="p-1">OK</th>
                    <th className="p-1">Name</th>
                    <th className="p-1">Phase</th>
                    <th className="p-1">Progress</th>
                    <th className="p-1">Due</th>
                    <th className="p-1">Start</th>
                    <th className="p-1">End</th>
                    <th className="p-1">Assignee</th>
                    <th className="p-1">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" aria-label="Sélectionner cette tâche" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
                      <td className="p-1 align-top">{r.name}</td>
                      <td className="p-1 align-top">{r.phase}</td>
                      <td className="p-1 align-top">{r.progress}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.due_date)}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.actual_start_date)}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.actual_end_date)}</td>
                      <td className="p-1 align-top">{r.assignee}</td>
                      <td className="p-1 align-top text-xs text-red-600">{(r.__errors || []).join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {entityType === 'projects' && (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-1">#</th>
                    <th className="p-1">OK</th>
                    <th className="p-1">Name</th>
                    <th className="p-1">Department</th>
                    <th className="p-1">Manager</th>
                    <th className="p-1">Status</th>
                    <th className="p-1">Planned Start</th>
                    <th className="p-1">Planned End</th>
                    <th className="p-1">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" aria-label="Sélectionner ce projet" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
                      <td className="p-1 align-top">{r.name}</td>
                      <td className="p-1 align-top">{r.department}</td>
                      <td className="p-1 align-top">{r.project_manager}</td>
                      <td className="p-1 align-top">{r.status}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.planned_start_date)}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.planned_end_date)}</td>
                      <td className="p-1 align-top text-xs text-red-600">{(r.__errors || []).join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {entityType === 'risks' && (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-1">#</th>
                    <th className="p-1">OK</th>
                    <th className="p-1">Title</th>
                    <th className="p-1">Criticality</th>
                    <th className="p-1">Status</th>
                    <th className="p-1">Date Identified</th>
                    <th className="p-1">Project</th>
                    <th className="p-1">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" aria-label="Sélectionner ce risque" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
                      <td className="p-1 align-top">{r.title}</td>
                      <td className="p-1 align-top">{r.criticality}</td>
                      <td className="p-1 align-top">{r.status}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.date_identified)}</td>
                      <td className="p-1 align-top">{r.project_id}</td>
                      <td className="p-1 align-top text-xs text-red-600">{(r.__errors || []).join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <Button onClick={upload} disabled={uploading}>{uploading ? 'Importation...' : 'Importer'}</Button>
        <Button variant="outline" onClick={() => { setFile(null); setMessage(''); setResult(null); }}>Réinitialiser</Button>
        {entityType === 'tasks' && (
          <Button variant="destructive" onClick={clearProjectTasks} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table (tâches)'}</Button>
        )}
        {entityType === 'projects' && (
          <Button variant="destructive" onClick={clearProjects} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table (projets)'}</Button>
        )}
        {entityType === 'risks' && (
          <Button variant="destructive" onClick={clearRisks} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table (risques)'}</Button>
        )}
        <Button variant="destructive" onClick={clearAllData} disabled={clearing}>
          {clearing ? 'Réinitialisation...' : 'Réinitialiser toutes les données'}
        </Button>
      </div>

      {/* Export existing tables to XLSX */}
      <div className="mt-8 border-t pt-4">
        <h2 className="text-lg font-semibold mb-2">Exporter les données</h2>
        <div className="text-sm text-muted-foreground mb-2">Télécharger les données actuelles pour analyse (Excel / Power BI)</div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => exportTable('projects')}>Exporter Projects</Button>
          <Button onClick={() => exportTable('tasks')}>Exporter Tasks</Button>
          <Button onClick={() => exportTable('ebs')}>Exporter EBs</Button>
          <Button onClick={() => exportTable('risks')}>Exporter Risks</Button>
          <Button onClick={() => exportTable('subtasks')}>Exporter Subtasks</Button>
          <Button onClick={() => exportTable('reminders')}>Exporter Reminders</Button>
          <Button onClick={() => exportTable('task_delays')}>Exporter Task Delays</Button>
          <Button onClick={() => exportTable('slippages')}>Exporter Slippages</Button>
          <Button variant="outline" onClick={() => exportAllTables(['projects','tasks','ebs','risks','subtasks','reminders','task_delays','slippages'])}>Exporter toutes les tables</Button>
        </div>
      </div>

  {message && <div className="mt-4 text-sm text-muted-foreground">{message}</div>}
      {result && (
        <div className="mt-4">
          <h3 className="font-semibold">Détails de l'import</h3>
          <pre className="text-xs mt-2 bg-slate-800 p-2 rounded text-white">{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}

      <div className="mt-6 text-sm text-muted-foreground">
        {entityType === 'tasks' && (
          <>Template attendu (tâches) : colonnes `name,description,phase,progress,dueDate,assignee,actualStartDate,actualEndDate` — format des dates : jj/mm/aaaa</>
        )}
        {entityType === 'projects' && (
          <>Template attendu (projets) : colonnes `name,description,department,projectManager,type,milestone,status,plannedStartDate,plannedEndDate,actualStartDate,actualEndDate` — format des dates : jj/mm/aaaa</>
        )}
        {entityType === 'risks' && (
          <>Template attendu (risques) : colonnes `title,description,status,impactClient,impactEntreprise,impactOperations,probability,criticality,mitigation,dateIdentified,dateClosed,preventiveMeasures,responsiblePerson,actionDeadline,monitoringMethod,effectivenessRating,observations` — format des dates : jj/mm/aaaa</>
        )}
      </div>
    </div>
  );
}
