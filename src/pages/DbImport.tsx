import React, { useEffect, useState } from 'react';
import { useApiProjects } from '../hooks/useApiProjects';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as XLSX from 'xlsx';
import supabase from '../lib/supabase';
import { persistMinActualStartDate } from '../lib/projectUtils';

export default function DbImport() {
  const { projects } = useApiProjects();
  const [entityType, setEntityType] = useState<'tasks' | 'projects' | 'ebs'>('tasks');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<any[] | null>(null);
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<any>(null);
  const [uploading, setUploading] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if ((entityType === 'tasks' || entityType === 'ebs') && projects && projects.length > 0) setProjectId(String(projects[0].id));
  }, [projects]);

  // helpers to parse dates (accept dd/mm/yyyy) and percentages (e.g. '60%' or 0.6)
  const parseDate = (val: any) => {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val.getTime())) return val.toISOString();
    const s = String(val).trim();
    if (/^\d{4}[\-/]\d{2}[\-/]\d{2}/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    const dm = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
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

  const parseProgress = (val: any) => {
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
        const rows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '', header: 0, raw: false });

        const parsed = (rows || []).map((r: any, idx: number) => {
          if (entityType === 'tasks') {
            const mapped = {
              __rowIndex: idx,
              name: r.name || r.Name || '',
              description: r.description || r.Description || '',
              phase: r.phase || r.Phase || '',
              progress: parseProgress(r.progress ?? r.Progress ?? r['Progress'] ?? ''),
              due_date: parseDate(r.dueDate || r.due_date || r.DueDate || r.Due || r['Due Date']),
              assignee: r.assignee || r.Assignee || '',
              actual_start_date: parseDate(r.actualStartDate || r.actual_start_date || r.ActualStartDate),
              actual_end_date: parseDate(r.actualEndDate || r.actual_end_date || r.ActualEndDate),
              project_id: projectId ? Number(projectId) : null,
            } as any;
            const errors: string[] = [];
            if (!mapped.name || String(mapped.name).trim().length === 0) errors.push('name requis');
            if (mapped.progress != null && (isNaN(mapped.progress) || mapped.progress < 0 || mapped.progress > 100)) errors.push('progress doit être entre 0 et 100');
            if (mapped.assignee && !String(mapped.assignee).includes('@')) errors.push('assignee semble invalide (email attendu)');
            return { ...mapped, __errors: errors };
          }

          if (entityType === 'ebs') {
            const mapped = {
              __rowIndex: idx,
              name: r.name || r.Name || '',
              description: r.description || r.Description || '',
              department: r.department || r.Department || '',
              requester: r.requester || r.Requester || '',
              objective: r.objective || r.Objective || '',
              impacted_tool: r.impacted_tool || r.impactedTool || r.ImpactedTool || '',
              impact_if_not_treated: r.impact_if_not_treated || r.impactIfNotTreated || r.ImpactIfNotTreated || '',
              request_type: r.requestType || r.request_type || r.RequestType || 'Evolution',
              status: r.status || r.Status || 'Soumise',
              validator_name: r.validatorName || r.validator_name || '',
              validator_role: r.validatorRole || r.validator_role || '',
              validation_date: parseDate(r.validationDate || r.validation_date || r.ValidationDate),
              project_id: r.projectId || r.project_id || null,
            } as any;
            const errors: string[] = [];
            if (!mapped.name || String(mapped.name).trim().length === 0) errors.push('name requis');
            return { ...mapped, __errors: errors };
          }

          // projects mapping
          const mapped = {
            __rowIndex: idx,
            name: r.name || r.Name || '',
            description: r.description || r.Description || '',
            department: r.department || r.Department || '',
            project_manager: r.projectManager || r.project_manager || r.ProjectManager || '',
            type: r.type || r.Type || '',
            milestone: r.milestone || r.Milestone || '',
            status: r.status || r.Status || 'Non commencé',
            planned_start_date: parseDate(r.plannedStartDate || r.planned_start_date || r.PlannedStartDate),
            planned_end_date: parseDate(r.plannedEndDate || r.planned_end_date || r.PlannedEndDate),
            actual_start_date: parseDate(r.actualStartDate || r.actual_start_date || r.ActualStartDate),
            actual_end_date: parseDate(r.actualEndDate || r.actual_end_date || r.ActualEndDate),
          } as any;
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
      } catch (e: any) {
        console.error('Preview parse failed', e);
        setMessage(`Impossible de prévisualiser le fichier: ${e?.message || String(e)}`);
        setPreviewRows(null);
        setSelectedRows({});
      }
    })();
  }, [file, projectId]);

  const downloadTemplate = async () => {
    try {
      setMessage('Génération du template...');
      let headers: string[] = [];
      let exampleRow: any[] = [];
      if (entityType === 'tasks') {
        headers = ['name','description','phase','progress','dueDate','assignee','actualStartDate','actualEndDate'];
        // example dates in dd/mm/yyyy
        exampleRow = ['Example task','Une description','dev','0','31/12/2025','alice@example.com','',''];
      } else {
        headers = ['name','description','department','projectManager','type','milestone','status','plannedStartDate','plannedEndDate','actualStartDate','actualEndDate'];
        // example dates in dd/mm/yyyy
        exampleRow = ['Example project','Une description','SERVICE CLIENTS','Mamy Hery','TTM','PLANIFICATION DU PROJET (T-1/T0)','En cours','01/10/2025','31/12/2025','',''];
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
      // fallback message
      setMessage('Impossible de générer le template côté client.');
      console.error('downloadTemplate error', err);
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

      // Parse rows; cellDates:true to get Date objects for date cells
  const rows: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '', header: 0, raw: false });
      if (!rows || rows.length === 0) {
        setMessage('Le fichier ne contient aucune ligne.');
        setUploading(false);
        return;
      }

      // if previewRows exists, use selected rows; otherwise fallback to parsing again
      let toInsert: any[] = [];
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
        } else if (entityType === 'ebs') {
          toInsert = previewRows.filter(r => selectedRows[r.__rowIndex]).map(r => ({
            department: r.department || null,
            requester: r.requester || null,
            description: r.description || null,
            objective: r.objective || null,
            impacted_tool: r.impacted_tool || r.impactedTool || null,
            impact_if_not_treated: r.impact_if_not_treated || r.impactIfNotTreated || null,
            request_type: r.request_type || r.requestType || 'Evolution',
            status: r.status || 'Soumise',
            validator_name: r.validator_name || r.validatorName || null,
            validator_role: r.validator_role || r.validatorRole || null,
            validation_date: r.validation_date || r.validationDate || null,
            project_id: r.project_id || r.projectId || null,
          }));
        }
      } else {
        // fallback: use the previous mapping
        if (entityType === 'tasks') {
          const mapped = rows.map((r: any) => ({
            name: r.name || r.Name || '',
            description: r.description || r.Description || '',
            phase: r.phase || r.Phase || '',
            progress: parseProgress(r.progress ?? r.Progress ?? ''),
            due_date: parseDate(r.dueDate || r.due_date || r.DueDate || r.Due || r['Due Date']),
            assignee: r.assignee || r.Assignee || '',
            actual_start_date: parseDate(r.actualStartDate || r.actual_start_date || r.ActualStartDate),
            actual_end_date: parseDate(r.actualEndDate || r.actual_end_date || r.ActualEndDate),
            project_id: Number(projectId),
          })).filter((row: any) => row.name && row.name.length > 0);
          toInsert = mapped;
        } else {
          const mapped = rows.map((r: any) => ({
            name: r.name || r.Name || '',
            description: r.description || r.Description || '',
            department: r.department || r.Department || null,
            project_manager: r.projectManager || r.project_manager || r.ProjectManager || null,
            type: r.type || r.Type || null,
            milestone: r.milestone || r.Milestone || null,
            status: r.status || r.Status || 'Non commencé',
            planned_start_date: parseDate(r.plannedStartDate || r.planned_start_date || r.PlannedStartDate),
            planned_end_date: parseDate(r.plannedEndDate || r.planned_end_date || r.PlannedEndDate),
            actual_start_date: parseDate(r.actualStartDate || r.actual_start_date || r.ActualStartDate),
            actual_end_date: parseDate(r.actualEndDate || r.actual_end_date || r.ActualEndDate),
          })).filter((row: any) => row.name && row.name.length > 0);
          toInsert = mapped;
        }
      }

      if (toInsert.length === 0) {
        setMessage('Aucune ligne sélectionnée pour l\'import.');
        setUploading(false);
        return;
      }

      setMessage(`Import de ${toInsert.length} lignes...`);
      let inserted: any = null;
      let error: any = null;
      if (entityType === 'tasks') {
        ({ data: inserted, error } = await supabase.from('tasks').insert(toInsert).select());
      } else if (entityType === 'projects') {
        ({ data: inserted, error } = await supabase.from('projects').insert(toInsert).select());
      } else if (entityType === 'ebs') {
        ({ data: inserted, error } = await supabase.from('ebs').insert(toInsert).select());
      }
      if (error) {
        console.error('Import error', error);
        setMessage(`Erreur lors de l'import: ${error.message}`);
        setResult({ error });
        setUploading(false);
        return;
      }

      setResult({ insertedCount: (inserted || []).length, inserted });
      if (entityType === 'tasks') {
        setMessage(`Import réussi: ${(inserted || []).length} tâches insérées.`);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('task:updated', { detail: { projectId } }));
        try { await persistMinActualStartDate(projectId); } catch (e) { console.warn('persist min after import failed', e); }
      } else {
        setMessage(`Import réussi: ${(inserted || []).length} projets insérés.`);
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('projects:imported', { detail: { count: (inserted || []).length } }));
      }
    } catch (err: any) {
      console.error('Upload failed', err);
      setMessage(`Erreur lors de l'import: ${err?.message || String(err)}`);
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
      const { data: rows } = await supabase.from('ebs').select('*');
      if (!rows || rows.length === 0) { setMessage('Aucun EB à exporter'); return; }
      const aoa = [] as any[];
      const headers = ['id','reference','department','requester','description','objective','impacted_tool','impact_if_not_treated','request_type','status','validator_name','validator_role','validation_date','project_id','created_at'];
      aoa.push(headers);
      (rows || []).forEach((r:any) => {
        aoa.push([r.id, r.reference, r.department, r.requester, r.description, r.objective, r.impacted_tool, r.impact_if_not_treated, r.request_type, r.status, r.validator_name, r.validator_role, r.validation_date, r.project_id, r.created_at]);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'ebs');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'phase-glide-ebs.xlsx'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage('Export EB généré.');
    } catch (e:any) { setMessage('Export EB échoué: ' + (e?.message||String(e))); }
  };

  // Generic exporter for any table name
  const exportTable = async (tableName: string) => {
    try {
      setMessage(`Export ${tableName} en cours...`);
      const { data: rows, error } = await supabase.from(tableName).select('*');
      if (error) throw error;
      if (!rows || rows.length === 0) {
        setMessage(`Aucune donnée dans la table ${tableName}`);
        return;
      }

      // Ensure consistent column order by using keys from first row
      const first = rows[0] as Record<string, any>;
      const headers = Object.keys(first);

      // Convert rows to plain values and normalize Dates
      const aoa: any[] = [];
      aoa.push(headers);
      rows.forEach((r: any) => {
        const row = headers.map(h => {
          const v = r[h];
          if (v === null || v === undefined) return '';
          if (v instanceof Date) return v.toISOString();
          // supabase may return timestamps as strings already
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
    } catch (e: any) {
      console.error('exportTable error', e);
      setMessage(`Export ${tableName} échoué: ${e?.message || String(e)}`);
    }
  };

  // Export multiple tables into one workbook, each table in its own sheet
  const exportAllTables = async (tables: string[]) => {
    try {
      setMessage('Export multi-tables en cours...');
      const wb = XLSX.utils.book_new();
      for (const tableName of tables) {
        try {
          const { data: rows, error } = await supabase.from(tableName).select('*');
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

          // compute union of keys to keep a consistent header order
          const headerSet = new Set<string>();
          rows.forEach((r: any) => Object.keys(r || {}).forEach(k => headerSet.add(k)));
          const headers = Array.from(headerSet);

          const aoa: any[] = [];
          aoa.push(headers);
          rows.forEach((r: any) => {
            const row = headers.map(h => {
              const v = r[h];
              if (v === null || v === undefined) return '';
              if (v instanceof Date) return v.toISOString();
              return typeof v === 'object' ? JSON.stringify(v) : String(v);
            });
            aoa.push(row);
          });
          const ws = XLSX.utils.aoa_to_sheet(aoa);
          XLSX.utils.book_append_sheet(wb, ws, tableName.substring(0,31)); // sheet names max 31 chars
        } catch (e:any) {
          console.error('exportAllTables inner error for', tableName, e);
        }
      }

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `phase-glide-all-tables.xlsx`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      setMessage('Export multi-tables généré.');
    } catch (e:any) {
      console.error('exportAllTables error', e);
      setMessage('Export multi-tables échoué: ' + (e?.message || String(e)));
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
    } catch (err: any) {
      console.error('clearProjectTasks failed', err);
      setMessage(`Erreur lors de la suppression: ${err?.message || String(err)}`);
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
    } catch (e:any) {
      console.error('clearProjects failed', e);
      setMessage(`Erreur lors de la suppression: ${e?.message || String(e)}`);
      setResult({ error: String(e) });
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
          <Button variant={entityType === 'ebs' ? undefined : 'outline'} onClick={() => setEntityType('ebs')}>EB</Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 mb-4">
        {entityType === 'tasks' && (
          <div>
            <Label>Projet</Label>
            <Select value={projectId ?? ''} onValueChange={(v) => setProjectId(v || null)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => (
                  <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div>
          <Label>Template</Label>
          <div className="flex gap-2">
              <Button onClick={() => entityType === 'ebs' ? downloadTemplateEB() : downloadTemplate()}>
                Télécharger le template XLSX
              </Button>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <Label>Fichier XLSX rempli</Label>
        <Input type="file" accept=".xlsx, .xls" onChange={(e:any) => setFile(e.target.files?.[0] ?? null)} />
      </div>

      {previewRows && (
        <div className="mb-4">
          <h3 className="font-semibold mb-2">Prévisualisation</h3>
          <div className="flex gap-2 mb-2">
            <Button onClick={() => {
              const sel: Record<number, boolean> = {};
              previewRows.forEach((r:any) => sel[r.__rowIndex] = true);
              setSelectedRows(sel);
            }}>Tout sélectionner</Button>
            <Button onClick={() => setSelectedRows({})}>Tout désélectionner</Button>
            <Button onClick={() => {
              const sel: Record<number, boolean> = {};
              previewRows.forEach((r:any) => sel[r.__rowIndex] = (r.__errors || []).length === 0);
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
                  {previewRows.map((r:any) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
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
                  {previewRows.map((r:any) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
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

            {entityType === 'ebs' && (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="p-1">#</th>
                    <th className="p-1">OK</th>
                    <th className="p-1">Name</th>
                    <th className="p-1">Department</th>
                    <th className="p-1">Requester</th>
                    <th className="p-1">Status</th>
                    <th className="p-1">Validation Date</th>
                    <th className="p-1">Project</th>
                    <th className="p-1">Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r:any) => (
                    <tr key={r.__rowIndex} className={(r.__errors || []).length ? 'opacity-70' : ''}>
                      <td className="p-1 align-top">{r.__rowIndex + 1}</td>
                      <td className="p-1 align-top"><input type="checkbox" checked={!!selectedRows[r.__rowIndex]} onChange={(e) => setSelectedRows(prev => ({ ...prev, [r.__rowIndex]: e.target.checked }))} /></td>
                      <td className="p-1 align-top">{r.name}</td>
                      <td className="p-1 align-top">{r.department}</td>
                      <td className="p-1 align-top">{r.requester}</td>
                      <td className="p-1 align-top">{r.status}</td>
                      <td className="p-1 align-top">{formatDisplayDate(r.validation_date)}</td>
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
        {entityType === 'tasks' ? (
          <Button variant="destructive" onClick={clearProjectTasks} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table (tâches)'}</Button>
        ) : (
          <Button variant="destructive" onClick={clearProjects} disabled={clearing}>{clearing ? 'Suppression...' : 'Vider la table (projets)'}</Button>
        )}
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
        {entityType === 'tasks' ? (
          <>Template attendu (tâches) : colonnes `name,description,phase,progress,dueDate,assignee,actualStartDate,actualEndDate` — format des dates : jj/mm/aaaa</>
        ) : (
          <>Template attendu (projets) : colonnes `name,description,department,projectManager,type,milestone,status,plannedStartDate,plannedEndDate,actualStartDate,actualEndDate` — format des dates : jj/mm/aaaa</>
        )}
      </div>
    </div>
  );
}
