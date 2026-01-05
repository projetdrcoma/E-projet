import { useEffect, useState } from 'react';
import supabase from '../lib/supabase';
import { Project, Task } from '../types/project';
import { getMinActualStartDate } from '../lib/projectUtils';
import { camelizeKeys } from '../lib/utils';

export function useSupabaseProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
  // include related tasks so the dashboard can compute progress/time consumed
      const { data, error } = await supabase.from('projects').select('*, tasks(*), slippages(*)');
      if (error) throw error;
      // Normalize snake_case -> camelCase for the frontend
      const normalized = (data || []).map((d: unknown) => {
        const p = camelizeKeys<Project>(d as unknown);
        // normalize tasks progress/dates if present
        if (Array.isArray(p.tasks)) {
          p.tasks = (p.tasks as Task[]).map((t: Partial<Task>) => {
            const copy: Partial<Task> = { ...t };
            // normalize progress
            const raw = (copy.progress as unknown) as number | string | null | undefined;
            let prog = 0;
            if (raw === null || raw === undefined || raw === '') prog = 0;
            else if (typeof raw === 'number') {
              if (raw > 0 && raw <= 1) prog = Math.round(raw * 100);
              else prog = Math.round(raw);
            } else if (typeof raw === 'string') {
              const s = raw.trim().replace('\u00A0','');
              if (s.includes('%')) prog = Math.round(Number(s.replace('%','').replace(',', '.')) || 0);
              else { const n = Number(s.replace(',', '.')); if (!isNaN(n)) prog = n > 0 && n <= 1 ? Math.round(n*100) : Math.round(n); }
            }
            copy.progress = Math.max(0, Math.min(100, prog));
            // normalize dates to ISO if possible (camelCase fields after camelize)
            try { if (copy.dueDate) copy.dueDate = new Date(copy.dueDate as string).toISOString(); } catch (_e) { /* ignore invalid date */ }
            try { if (copy.actualStartDate) copy.actualStartDate = new Date(copy.actualStartDate as string).toISOString(); } catch (_e) { /* ignore invalid date */ }
            try { if (copy.actualEndDate) copy.actualEndDate = new Date(copy.actualEndDate as string).toISOString(); } catch (_e) { /* ignore invalid date */ }
            return copy;
          });
        }
        // normalize slippages minimal fields for date safety
        if (Array.isArray((p as unknown as Record<string, unknown>).slippages)) {
          (p as unknown as Record<string, unknown>).slippages = ((p as unknown as Record<string, unknown>).slippages as unknown[]).map((s: unknown) => {
            const c = { ...(s as Record<string, unknown>) } as Record<string, unknown>;
            try { if (c.newEndDate) c.newEndDate = new Date(String(c.newEndDate)).toISOString(); else if (c.new_end) c.newEndDate = new Date(String(c.new_end)).toISOString(); } catch (_e) { /* ignore */ }
            try { if (c.dateRecorded) c.dateRecorded = new Date(String(c.dateRecorded)).toISOString(); else if (c.date_recorded) c.dateRecorded = new Date(String(c.date_recorded)).toISOString(); } catch (_e) { /* ignore */ }
            return c;
          });
        }

        // set project's actualStartDate from earliest task actualStartDate
        const minActual = getMinActualStartDate(p as unknown as Project);
        if (minActual) (p as unknown as Record<string, unknown>).actualStartDate = minActual as unknown;
        return p as Project;
      });
      setProjects(normalized);
      } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'message' in err ? String((err as any).message) : String(err);
      setError(message || 'Erreur lors du chargement des projets');
    } finally {
      setLoading(false);
    }
  };

  // Helper: convert camelCase keys to snake_case for PostgREST / Supabase columns
  const toSnakeCasePayload = (obj: Record<string, unknown>) => {
    const out: Record<string, unknown> = {};
    Object.entries(obj).forEach(([k, v]) => {
      const snake = k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
      out[snake] = v;
    });
    return out;
  };

  const addProject = async (project: Partial<Project>) => {
    setError(null);
    try {
      console.debug('Adding project payload:', project);
      const payload = toSnakeCasePayload(project as Record<string, unknown>);
      console.debug('Adding project payload (snake_case):', payload);
      const { data, error } = await supabase.from('projects').insert([payload]).select().single();
      if (error) {
        try { console.error('Supabase insert error:', JSON.stringify(error, null, 2)); } catch (e) { console.error('Supabase insert error (non-serializable):', error); }
        console.error('Payload was:', JSON.stringify(project, null, 2));
        throw error;
      }
      const normalized = camelizeKeys<Project>(data);
      setProjects(prev => [...prev, normalized]);
      return normalized;
    } catch (err: unknown) {
      const m = err && typeof err === 'object' && 'message' in err ? String((err as any).message) : String(err);
      setError(m || 'Erreur lors de l’ajout du projet');
      return null;
    }
  };

  const updateProject = async (id: number | string, project: Partial<Project>) => {
    setError(null);
    try {
      console.debug('Updating project id=', id, 'payload:', project);
      const payload = toSnakeCasePayload(project as Record<string, unknown>);
      console.debug('Updating project payload (snake_case):', payload);
      const { data, error } = await supabase.from('projects').update(payload).eq('id', id).select().single();
      if (error) {
        try { console.error('Supabase update error:', JSON.stringify(error, null, 2)); } catch (e) { console.error('Supabase update error (non-serializable):', error); }
        console.error('Payload was:', JSON.stringify(project, null, 2));
        throw error;
      }
      const normalized = camelizeKeys<Project>(data);
      setProjects(prev => prev.map(p => String(p.id) === String(id) ? normalized : p));
      return normalized;
    } catch (err: unknown) {
      const m = err && typeof err === 'object' && 'message' in err ? String((err as any).message) : String(err);
      setError(m || 'Erreur lors de la modification du projet');
      return null;
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  // Listen for task changes (imports / deletes) and refresh projects list
  useEffect(() => {
    const handler = (e: Event) => { const payload = (e as CustomEvent)?.detail; if (!payload) return; fetchProjects(); };
    window.addEventListener('task:updated', handler as EventListener);
    window.addEventListener('project:tasks:cleared', handler as EventListener);
    return () => { window.removeEventListener('task:updated', handler as EventListener); window.removeEventListener('project:tasks:cleared', handler as EventListener); };
  }, []);

  return { projects, loading, error, fetchProjects, addProject, updateProject };
}
